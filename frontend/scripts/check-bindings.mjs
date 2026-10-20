// Controllo anti-regressione del restyling: confronta la parte "viva" dei template
// (binding, eventi, blocchi @if/@for, riferimenti #, direttive e attributi funzionali)
// tra un commit di riferimento e i file attuali. Le classi e i testi statici sono ignorati.
//
// Uso: node scripts/check-bindings.mjs [ref]   (ref predefinito: main)
import { execSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';

const ref = process.argv[2] ?? 'main';
const root = execSync('git rev-parse --show-toplevel').toString().trim();
const prefix = execSync('git rev-parse --show-prefix').toString().trim();

// Attributi che contano per il funzionamento (oltre a quelli tra [] e ()).
const FUNCTIONAL = /^(routerLink|routerLinkActive|ariaCurrentWhenActive|formControlName|formGroup|ngModel|type|name|value|min|max|step|required|disabled|readonly|for|id|href|src|draggable|multiple|accept|autocomplete|maxlength|minlength|pattern|rows|role|tabindex|aria-[a-z-]+|method|action|selected|checked|open|target|download)$/;

function tokens(html) {
  const out = [];
  html = html.replace(/<!--[\s\S]*?-->/g, '');
  for (const m of html.matchAll(/\{\{([\s\S]*?)\}\}/g)) out.push(`interp:${m[1].replace(/\s+/g, ' ').trim()}`);
  for (const m of html.matchAll(/@(if|else if|for|switch|case|defer|let)\s*(\([^\n]*?\))?\s*(?=\{|;)/g)) {
    out.push(`block:@${m[1]} ${(m[2] ?? '').replace(/\s+/g, ' ').trim()}`);
  }
  for (const m of html.matchAll(/@(else|empty|default|placeholder|loading|error)\b/g)) out.push(`block:@${m[1]}`);
  for (const tag of html.matchAll(/<([a-zA-Z][\w-]*)((?:\s+[^\s=>\/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*\/?>/g)) {
    const name = tag[1];
    if (name.includes('-')) out.push(`component:<${name}>`);
    for (const a of tag[2].matchAll(/([^\s=>\/]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s>]+))?/g)) {
      const attr = a[1];
      const val = (a[2] ?? '').replace(/^["']|["']$/g, '').replace(/\s+/g, ' ').trim();
      if (/^[\[(*#]/.test(attr) || attr.startsWith('[(') || FUNCTIONAL.test(attr)) {
        out.push(`attr:<${name}> ${attr}=${val}`);
      }
    }
  }
  return out;
}

const files = execSync(`git ls-tree -r --name-only ${ref} -- src`, { cwd: process.cwd() })
  .toString().split('\n').filter((f) => f.endsWith('.html'));

let problems = 0;
for (const file of files) {
  const before = tokens(execSync(`git show ${ref}:${prefix}${file}`, { cwd: root }).toString());
  const path = `${process.cwd()}/${file}`;
  if (!existsSync(path)) {
    console.log(`MANCANTE  ${file}`);
    problems++;
    continue;
  }
  const after = tokens(readFileSync(path, 'utf8'));
  const count = (list) => list.reduce((m, t) => m.set(t, (m.get(t) ?? 0) + 1), new Map());
  const a = count(before), b = count(after);
  const lost = [...a].filter(([t, n]) => (b.get(t) ?? 0) < n).map(([t]) => t);
  const added = [...b].filter(([t, n]) => (a.get(t) ?? 0) < n).map(([t]) => t);
  if (lost.length || added.length) {
    problems++;
    console.log(`\n${file}`);
    lost.forEach((t) => console.log(`  - ${t}`));
    added.forEach((t) => console.log(`  + ${t}`));
  }
}
console.log(problems ? `\n${problems} template con differenze funzionali da verificare.` : `Nessuna differenza funzionale nei ${files.length} template rispetto a ${ref}.`);
process.exit(problems ? 1 : 0);
