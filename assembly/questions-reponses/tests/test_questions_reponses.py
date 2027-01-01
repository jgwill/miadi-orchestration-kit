"""Le circuit complet sans réseau : faux r2-media, faux email-notify, vrai webhook sur 127.0.0.1."""
import base64
import json
import os
import re
import socket
import subprocess
import tempfile
import time
import unittest
import urllib.error
import urllib.request
from pathlib import Path

PAQUET = Path(__file__).resolve().parent.parent
OUTIL = str(PAQUET / "questions-reponses")
ORIGINE = "https://media.example.org"

FAUX_R2 = """#!/bin/sh
h=$(sha256sum "$2" | cut -c1-16)
echo "stored" >&2
echo "https://media.example.org/$R2_MEDIA_NAMESPACE/$h/$(basename "$2")"
"""
FAUX_COURRIEL = """#!/usr/bin/python3
import json, os, sys
with open(os.environ["FAUX_COURRIELS"], "a") as fh:
    fh.write(json.dumps({"args": sys.argv[1:], "config": os.environ["ASSEMBLY_TEAMS_CONFIG"]}) + "\\n")
if os.environ.get("FAUX_ECHEC"):
    print("email-notify: kept in outbox", file=sys.stderr); sys.exit(1)
print("Subject: x\\nMessage-ID: <abc.1@eury>")
"""


class Circuit(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        t = Path(self.tmp.name)
        (t / "bin").mkdir()
        for nom, texte in (("r2-media", FAUX_R2), ("email-notify", FAUX_COURRIEL)):
            (t / "bin" / nom).write_text(texte)
            (t / "bin" / nom).chmod(0o755)
        self.courriels = t / "courriels.jsonl"
        self.env = dict(os.environ, QR_CONFIG=str(t / "plans"), QR_ETAT=str(t / "etat"),
                        QR_R2_MEDIA=str(t / "bin/r2-media"), FAUX_COURRIELS=str(self.courriels),
                        PATH="%s:/usr/bin:/bin" % (t / "bin"))
        self.env.pop("FAUX_ECHEC", None)
        self.etat = t / "etat" / "essai"
        self.fichier = Path(self.outil("nouveau", "essai").strip())
        self.changer(lambda c: c["webhook"].update(origine=ORIGINE))
        self.service = None

    def tearDown(self):
        self.arreter()
        self.tmp.cleanup()

    def outil(self, *args, code=0):
        p = subprocess.run([OUTIL, *args], env=self.env, capture_output=True, text=True)
        self.assertEqual(p.returncode, code, p.stdout + p.stderr)
        return p.stdout if code == 0 else p.stdout + p.stderr

    def changer(self, geste):
        c = json.loads(self.fichier.read_text())
        geste(c)
        self.fichier.write_text(json.dumps(c))

    def demarrer(self):
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0))
            self.port = s.getsockname()[1]
        self.service = subprocess.Popen([OUTIL, "service", "--port", str(self.port)], env=self.env,
                                        stderr=subprocess.DEVNULL)
        for _ in range(100):
            try:
                return urllib.request.urlopen("http://127.0.0.1:%d/questions-reponses/sante" % self.port).close()
            except urllib.error.URLError:
                time.sleep(0.05)
        self.fail("le service ne démarre pas")

    def arreter(self):
        if self.service:
            self.service.terminate()
            self.service.wait()
            self.service = None

    def publier(self, *args):
        url = self.outil("publier", "essai", *args).strip()
        return url, re.search(r"/([0-9a-f]{16})/", url).group(1)

    def demander(self, cle, corps=None, methode=None, origine=ORIGINE, plan="essai", type_="application/json"):
        tetes = {"X-Cle-Page": cle}
        if origine:
            tetes["Origin"] = origine
        if corps is not None:
            tetes["Content-Type"] = type_
            corps = corps if isinstance(corps, bytes) else json.dumps(corps).encode()
        req = urllib.request.Request("http://127.0.0.1:%d/questions-reponses/%s/reponses" % (self.port, plan),
                                     data=corps, headers=tetes, method=methode)
        try:
            with urllib.request.urlopen(req) as r:
                return r.status, json.loads(r.read() or b"null"), r.headers
        except urllib.error.HTTPError as e:
            with e:
                return e.code, json.loads(e.read()), e.headers

    def envoyer(self, cle, n=1, **autres):
        return self.demander(cle, dict({"question": "Q1", "auteur": "mia", "texte": "Oui.",
                                        "envoi": "envoi-%04d" % n, "test": False}, **autres))

    def attendre_courriels(self, n):
        for _ in range(100):
            notes = self.etat / "notifications.jsonl"
            if notes.exists() and len(notes.read_text().splitlines()) >= n:
                return [json.loads(l) for l in self.courriels.read_text().splitlines()]
            time.sleep(0.05)
        self.fail("courriel non parti")

    def test_une_reponse_fait_tout_le_chemin(self):
        _, cle = self.publier()
        self.demarrer()
        texte = "  Oui, ça me va.\n« Même » <b>ici</b> 🌳 "
        code, recu, tetes = self.envoyer(cle, texte=texte)
        self.assertEqual(code, 201)
        self.assertEqual(tetes["Access-Control-Allow-Origin"], ORIGINE)
        code, page, _ = self.demander(cle)
        self.assertEqual((code, page["reponses"][0]["texte"]), (200, texte))
        self.assertNotIn("envoi", page["reponses"][0])
        self.assertNotIn("config", json.dumps(page["plan"]))
        c = self.attendre_courriels(1)[0]
        a = dict(zip(c["args"][::2], c["args"][1::2]))
        self.assertEqual(a["--session"], "A2-nom-de-la-session-qui-demande")
        self.assertEqual(a["--version"], recu["reponse"]["id"])
        self.assertIn("Réponse de Mia à Q1", a["--summary"])
        self.assertTrue(c["config"].endswith("/.config/assembly/config") and c["config"].startswith("/"))
        r = json.loads(self.outil("reponses", "essai", "--json"))
        self.assertEqual((r["auteur"], r["question"], r["texte"], r["fil"], r["courriel"]["message_id"]),
                         ("mia", "Q1", texte, "A2-nom-de-la-session-qui-demande", "<abc.1@eury>"))

    def test_le_meme_envoi_deux_fois_ne_compte_qu_une_fois(self):
        _, cle = self.publier()
        self.demarrer()
        un, deux = self.envoyer(cle), self.envoyer(cle)
        self.assertEqual((un[0], deux[0]), (201, 200))
        self.assertEqual(un[1], deux[1])
        self.attendre_courriels(1)
        time.sleep(0.3)
        self.assertEqual(len(self.attendre_courriels(1)), 1)

    def test_refus(self):
        _, cle = self.publier()
        self.demarrer()
        self.assertEqual(self.demander("0" * 16)[0], 403)
        self.assertEqual(self.demander("")[0], 403)
        self.assertEqual(self.envoyer("0" * 16)[0], 403)
        self.assertEqual(self.demander(cle, origine="https://ailleurs.example")[0], 403)
        self.assertEqual(self.demander(cle, plan="inconnu")[0], 404)
        for mauvais in ({"auteur": "cosmo"}, {"auteur": "test"}, {"question": "Q2"}, {"question": "Q9"},
                        {"texte": "   "}, {"texte": 3}, {"texte": "x" * 8001}, {"envoi": "!"}):
            self.assertEqual(self.envoyer(cle, **mauvais)[0], 400, mauvais)
        self.assertEqual(self.demander(cle, b"pas du json")[0], 400)
        self.assertEqual(self.demander(cle, b"[]")[0], 400)
        self.assertEqual(self.demander(cle, b"{}", type_="text/plain")[0], 415)
        self.assertEqual(self.demander(cle, b"x" * 40001)[0], 413)
        self.assertEqual(self.demander(cle)[1]["reponses"], [])

    def test_limite_par_heure(self):
        self.changer(lambda c: c["webhook"].update(limite_par_heure=2))
        _, cle = self.publier()
        self.demarrer()
        self.assertEqual([self.envoyer(cle, n)[0] for n in (1, 2, 3)], [201, 201, 429])

    def test_collaborateur_ajoute_sans_republier_et_fil_par_question(self):
        _, cle = self.publier()
        self.demarrer()
        self.assertEqual(self.envoyer(cle, auteur="iggy")[0], 400)

        def geste(c):
            c["collaborateurs"].append({"id": "iggy", "nom": "Iggy"})
            c["questions"][0]["fil"] = "A4-autre-fil"
            c["questions"][0]["notify"] = "nyro"
            c["notify"]["destinataires"]["nyro"] = {"config": "/ailleurs/config"}
        self.changer(geste)
        code, recu, _ = self.envoyer(cle, auteur="iggy")
        self.assertEqual((code, recu["reponse"]["fil"]), (201, "A4-autre-fil"))
        c = self.attendre_courriels(1)[0]
        self.assertEqual(c["config"], "/ailleurs/config")
        self.assertIn("A4-autre-fil", c["args"])

    def test_reponse_de_test_puis_effacee(self):
        _, cle = self.publier()
        self.demarrer()
        self.envoyer(cle, 1)
        self.assertEqual(self.envoyer(cle, 2, auteur="test", test=True)[0], 201)
        self.assertIn("TEST, à ignorer", json.dumps(self.attendre_courriels(2)[1], ensure_ascii=False))
        self.outil("effacer", "essai", "--tests")
        reste = self.demander(cle)[1]["reponses"]
        self.assertEqual([r["auteur"] for r in reste], ["mia"])
        self.assertIn("inconnu", self.outil("effacer", "essai", "Q1-rien", code=1))

    def test_courriel_rattrape_au_redemarrage_et_echec_note(self):
        _, cle = self.publier()
        self.demarrer()
        self.envoyer(cle)
        self.attendre_courriels(1)
        self.arreter()
        (self.etat / "notifications.jsonl").unlink()      # comme si l'arrêt avait coupé l'envoi
        self.env["FAUX_ECHEC"] = "1"
        self.demarrer()
        self.assertEqual(len(self.attendre_courriels(1)), 2)
        self.assertIn("PAS envoyé", self.outil("reponses", "essai"))

    def test_republier_et_revoquer(self):
        url1, cle1 = self.publier()
        url2, cle2 = self.publier()
        self.assertNotEqual(cle1, cle2)                   # même contenu, adresse impossible à deviner
        self.demarrer()
        self.assertEqual((self.demander(cle1)[0], self.demander(cle2)[0]), (200, 200))
        url3, cle3 = self.publier("--revoquer")
        self.assertEqual([self.demander(c)[0] for c in (cle1, cle2, cle3)], [403, 403, 200])
        self.assertEqual(self.outil("lien", "essai").strip(), url3)

    def test_configuration_fautive(self):
        self.changer(lambda c: (c.pop("fil"), c["questions"][0].pop("texte"), c["notify"].update(destinataire="x")))
        sortie = self.outil("verifier", "essai", code=1)
        for mot in ("« fil »", "question Q1 : « texte »", "notify.destinataire"):
            self.assertIn(mot, sortie)

    def test_images_dans_la_page_et_dans_la_lecture(self):
        dossier = self.fichier.parent / "essai-images"
        dossier.mkdir()
        svg = b'<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>'
        (dossier / "a.svg").write_bytes(svg)
        self.changer(lambda c: c["questions"][0].update(images=[{"fichier": "essai-images/a.svg", "texte": "Un carré."}]))
        self.assertIn("bon", self.outil("verifier", "essai"))
        url, cle = self.publier()
        html = next(self.etat.glob("*.html")).read_text()
        self.assertIn("data:image/svg+xml;base64,", html)
        self.assertNotIn("essai-images", html)
        self.demarrer()
        code, lu, _ = self.demander(cle)
        im = lu["plan"]["questions"][0]["images"][0]
        self.assertEqual(code, 200)
        self.assertEqual(im["texte"], "Un carré.")
        self.assertEqual(base64.b64decode(im["src"].split(",", 1)[1]), svg)
        self.assertEqual(lu["plan"]["questions"][1]["images"], [])

    def test_images_fautives(self):
        (self.fichier.parent / "gros.png").write_bytes(b"0" * 400_001)
        self.changer(lambda c: c["questions"][0].update(images=[
            {"fichier": "absente.svg", "texte": "x"}, {"fichier": "gros.png", "texte": "x"},
            {"fichier": "page.html", "texte": "x"}, {"fichier": "a.svg"}]))
        sortie = self.outil("verifier", "essai", code=1)
        for mot in ("image 1 : ", "introuvable", "image 2 : gros.png dépasse", "image 3 : page.html n'est pas",
                    "image 4 : « fichier » et « texte »"):
            self.assertIn(mot, sortie)

    def test_la_page_ne_laisse_rien_s_echapper(self):
        self.changer(lambda c: c.update(titre="</script><script>alert(1)</script>"))
        self.outil("publier", "essai", "--essai")
        page = (self.etat / "mon-plan.html") if (self.etat / "mon-plan.html").exists() else self.etat / "essai.html"
        html = page.read_text()
        self.assertEqual(html.count("<script"), 2)
        self.assertIn("noindex", html)
        self.assertNotIn(".config", html)
        self.assertNotIn("{{", html)


if __name__ == "__main__":
    unittest.main()
