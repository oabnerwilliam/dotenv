// Hook `PreToolUse` de `Bash` e `PowerShell`: suíte completa só com a confirmação do usuário.
import { text } from 'node:stream/consumers';
import { suiteReason } from '../../scripts/lib/suite-guard.mjs';

let command;
try {
  command = JSON.parse(await text(process.stdin)).tool_input?.command;
} catch {
  process.exit(0); // Entrada ilegível: não é este hook que vai travar o trabalho.
}

const reason = typeof command === 'string' ? suiteReason(command) : null;
if (reason) {
  console.log(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'ask',
        permissionDecisionReason: reason,
      },
    }),
  );
}
