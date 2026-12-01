import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { registerGuards } from '../lib/guards.mjs';

export default function toolGuards(pi: ExtensionAPI) {
  registerGuards(pi);
}
