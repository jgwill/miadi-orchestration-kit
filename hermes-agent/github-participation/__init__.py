"""Native, inert-on-registration Hermes GitHub participation plugin."""

from pathlib import Path

NAME = "github-participation"


def _setup(parser):
    commands = parser.add_subparsers(dest="operation", required=True)
    commands.add_parser("status", help="Show local configuration and receipt counts")
    check = commands.add_parser("check", help="Evaluate one exact source without generation or publication")
    check.add_argument("url")
    once = commands.add_parser("once", help="Process one exact source; preview unless --apply is passed")
    once.add_argument("url")
    once.add_argument("--apply", action="store_true", help="Allow this source to generate and publish a reply")
    reconcile = commands.add_parser("reconcile", help="Read back an uncertain publication without posting")
    reconcile.add_argument("url")


def register(ctx):
    def dispatch(args):
        from .cli import dispatch as run
        run(ctx, args)

    ctx.register_cli_command(NAME, "Participate in an approved GitHub issue", _setup, dispatch)
    ctx.register_skill("github-participation-operator",
                       Path(__file__).parent / "skills" / "github-participation-operator" / "SKILL.md")
