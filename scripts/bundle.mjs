import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function toModuleId(absPath) {
  return path.relative(ROOT, absPath).split(path.sep).join('/');
}

function collectGraph(entryAbsPath) {
  const visited = new Set();
  const order = [];
  const sources = new Map();

  function visit(absPath) {
    const norm = path.resolve(absPath);
    if (visited.has(norm)) return;
    visited.add(norm);

    const code = fs.readFileSync(norm, 'utf8');
    sources.set(norm, code);

    const importRegex = /^\s*import\s+[\s\S]*?\s+from\s+['"]([^'"]+)['"]\s*;?/gm;
    let match;
    while ((match = importRegex.exec(code)) !== null) {
      const rel = match[1];
      if (!rel.startsWith('.')) {
        throw new Error(`Import externe interdit dans ${toModuleId(norm)}: ${rel}`);
      }
      const depAbs = path.resolve(path.dirname(norm), rel);
      visit(depAbs);
    }
    order.push(norm);
  }

  visit(entryAbsPath);
  return { order, sources };
}

function transformModule(absPath, code) {
  const dir = path.dirname(absPath);
  const exportedNames = new Set();

  let out = code;

  // 1. Remplacer les imports nommés / default / namespace
  out = out.replace(
    /^\s*import\s+\{\s*([\s\S]*?)\s*\}\s+from\s+['"]([^'"]+)['"]\s*;?/gm,
    (_, specifiers, rel) => {
      const targetId = toModuleId(path.resolve(dir, rel));
      const mapped = specifiers
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => {
          const parts = s.split(/\s+as\s+/);
          return parts.length === 2 ? `${parts[0].trim()}: ${parts[1].trim()}` : parts[0].trim();
        })
        .join(', ');
      return `const { ${mapped} } = __require(${JSON.stringify(targetId)});`;
    }
  );

  out = out.replace(
    /^\s*import\s+\*\s+as\s+([A-Za-z_$][\w$]*)\s+from\s+['"]([^'"]+)['"]\s*;?/gm,
    (_, ns, rel) => {
      const targetId = toModuleId(path.resolve(dir, rel));
      return `const ${ns} = __require(${JSON.stringify(targetId)});`;
    }
  );

  out = out.replace(
    /^\s*import\s+([A-Za-z_$][\w$]*)\s+from\s+['"]([^'"]+)['"]\s*;?/gm,
    (_, defName, rel) => {
      const targetId = toModuleId(path.resolve(dir, rel));
      return `const ${defName} = __require(${JSON.stringify(targetId)}).default;`;
    }
  );

  // 2. Remplacer export default
  out = out.replace(/^\s*export\s+default\s+/gm, 'exports.default = ');

  // 3. Remplacer export const / let / var / function / class
  out = out.replace(
    /^\s*export\s+(const|let|var)\s+([A-Za-z_$][\w$]*)/gm,
    (_, kind, name) => {
      exportedNames.add(name);
      return `${kind} ${name}`;
    }
  );

  out = out.replace(
    /^\s*export\s+(async\s+)?function\s+([A-Za-z_$][\w$]*)/gm,
    (_, asyncKw, name) => {
      exportedNames.add(name);
      return `${asyncKw || ''}function ${name}`;
    }
  );

  out = out.replace(
    /^\s*export\s+class\s+([A-Za-z_$][\w$]*)/gm,
    (_, name) => {
      exportedNames.add(name);
      return `class ${name}`;
    }
  );

  // 4. Remplacer export { a, b as c };
  out = out.replace(/^\s*export\s+\{\s*([\s\S]*?)\s*\}\s*;?/gm, (_, specifiers) => {
    return specifiers
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => {
        const parts = s.split(/\s+as\s+/);
        if (parts.length === 2) {
          return `exports.${parts[1].trim()} = ${parts[0].trim()};`;
        }
        return `exports.${parts[0].trim()} = ${parts[0].trim()};`;
      })
      .join('\n');
  });

  if (exportedNames.size > 0) {
    const footer = Array.from(exportedNames)
      .map((name) => `exports.${name} = ${name};`)
      .join('\n');
    out = `${out}\n${footer}\n`;
  }

  return out;
}

export function buildBundle() {
  const entryAbs = path.join(ROOT, 'src', 'main.js');
  const htmlPath = path.join(ROOT, 'index.html');
  const cssPath = path.join(ROOT, 'style.css');
  const distDir = path.join(ROOT, 'dist');
  const outHtmlPath = path.join(distDir, 'olympia-zeus.html');

  const { order, sources } = collectGraph(entryAbs);
  const entryId = toModuleId(entryAbs);

  const moduleEntries = order.map((absPath) => {
    const id = toModuleId(absPath);
    const transformed = transformModule(absPath, sources.get(absPath));
    return `  ${JSON.stringify(id)}: function(exports, __require) {\n${transformed}\n  }`;
  });

  const bundledJs = `(() => {\n'use strict';\nconst __modules = {\n${moduleEntries.join(',\n')}\n};\nconst __cache = Object.create(null);\nfunction __require(id) {\n  if (__cache[id]) return __cache[id].exports;\n  const fn = __modules[id];\n  if (!fn) throw new Error('Module introuvable: ' + id);\n  const mod = { exports: {} };\n  __cache[id] = mod;\n  fn(mod.exports, __require);\n  return mod.exports;\n}\n__require(${JSON.stringify(entryId)});\n})();\n`;

  // Validation syntaxique stricte
  new vm.Script(bundledJs, { filename: 'olympia-zeus.bundle.js' });

  const css = fs.readFileSync(cssPath, 'utf8');
  let html = fs.readFileSync(htmlPath, 'utf8');

  html = html.replace(
    /<link\s+rel=["']stylesheet["']\s+href=["']\.\/style\.css["']\s*\/?>/,
    `<style>\n${css}\n</style>`
  );

  html = html.replace(
    /<script\s+type=["']module["']\s+src=["']\.\/src\/main\.js["']\s*><\/script>/,
    `<script>\n${bundledJs}\n</script>`
  );

  if (/<script\s+[^>]*src=/i.test(html) || /<link\s+[^>]*href=/i.test(html)) {
    throw new Error('Le bundle HTML contient encore une balise <script src> ou <link href>.');
  }
  if (/https?:\/\//i.test(html)) {
    throw new Error('Le bundle HTML contient une référence externe http(s):// interdite.');
  }

  fs.mkdirSync(distDir, { recursive: true });
  fs.writeFileSync(outHtmlPath, html, 'utf8');

  return {
    outHtmlPath,
    moduleCount: order.length,
    sizeBytes: Buffer.byteLength(html, 'utf8'),
    bundledJs,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const res = buildBundle();
  console.log(
    `Bundle généré : ${res.outHtmlPath} (${res.moduleCount} modules, ${(res.sizeBytes / 1024).toFixed(1)} Ko)`
  );
}
