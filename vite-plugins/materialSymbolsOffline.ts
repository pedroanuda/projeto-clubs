import fs from 'node:fs';
import path from 'node:path';
import type { Plugin, ResolvedConfig } from 'vite';

const VIRTUAL_CSS_ID = 'virtual:material-symbols-offline.css';
const RESOLVED_VIRTUAL_CSS_ID = '\0' + VIRTUAL_CSS_ID;

const ACTIFY_ICON_SUFFIX = 'actify/dist/components/Icon/Icon.mjs';
const FONT_SOURCE_REL =
  'node_modules/@fontsource-variable/material-symbols-outlined/files/material-symbols-outlined-icons-fill-normal.woff2';
const SUBSET_CACHE_REL = 'node_modules/.cache/material-symbols-outlined-subset.woff2';

export interface MaterialSymbolsOfflineOptions {
  /** Extra icon names to always include in the production subset (case-insensitive). */
  extraIcons?: string[];
  /** Log subset summary during production build. Defaults to true. */
  verbose?: boolean;
}

const IDENTIFIER_RE = /^[A-Za-z][A-Za-z0-9_]*$/;

function walkFiles(dir: string, extensions: Set<string>, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, extensions, out);
    } else if (entry.isFile() && extensions.has(path.extname(entry.name))) {
      out.push(full);
    }
  }
  return out;
}

function addCandidate(set: Set<string>, raw: string) {
  const trimmed = raw.trim();
  if (trimmed && IDENTIFIER_RE.test(trimmed)) {
    set.add(trimmed.toLowerCase());
  }
}

function extractStringLiterals(snippet: string, out: Set<string>) {
  const strRe = /['"`]([A-Za-z][A-Za-z0-9_]*)['"`]/g;
  let m: RegExpExecArray | null;
  while ((m = strRe.exec(snippet)) !== null) {
    addCandidate(out, m[1]);
  }
}

function collectCandidateIcons(root: string, extraIcons: string[]): Set<string> {
  const candidates = new Set<string>();

  for (const icon of extraIcons) {
    addCandidate(candidates, icon);
  }

  // 1. Scan project src/ files
  const srcDir = path.join(root, 'src');
  const srcFiles = walkFiles(srcDir, new Set(['.ts', '.tsx']));

  for (const file of srcFiles) {
    const content = fs.readFileSync(file, 'utf8');

    // a) <Icon ...>...</Icon> blocks (static text and expressions inside)
    const iconTagRe = /<Icon\b[^>]*>([\s\S]*?)<\/Icon>/g;
    let m: RegExpExecArray | null;
    while ((m = iconTagRe.exec(content)) !== null) {
      const inner = m[1].trim();
      if (!inner) continue;
      if (IDENTIFIER_RE.test(inner)) {
        addCandidate(candidates, inner);
      } else {
        extractStringLiterals(inner, candidates);
      }
    }

    // b) JSX props with "icon" in the name: icon="Mail", icon={...}, badgeIcon="..."
    const jsxIconPropStrRe = /\b[A-Za-z0-9_]*[Ii]con\s*=\s*['"]([A-Za-z][A-Za-z0-9_]*)['"]/g;
    while ((m = jsxIconPropStrRe.exec(content)) !== null) {
      addCandidate(candidates, m[1]);
    }
    const jsxIconPropExprRe = /\b[A-Za-z0-9_]*[Ii]con\s*=\s*\{([^}]*)\}/g;
    while ((m = jsxIconPropExprRe.exec(content)) !== null) {
      extractStringLiterals(m[1], candidates);
    }

    // c) Object properties / assignments with "icon" in the name:
    //    icon: 'Content_Copy', icon = 'check_circle', DEFAULT_SERVICE_ICON = 'pets'
    const propIconRe =
      /\b[A-Za-z0-9_]*(?:[Ii]con|ICON)\s*[:=]\s*['"`]([A-Za-z][A-Za-z0-9_]*)['"`]/g;
    while ((m = propIconRe.exec(content)) !== null) {
      addCandidate(candidates, m[1]);
    }

    // d) Object literals assigned to *Icons variables (e.g. possibleIcons = { ... })
    const iconMapObjRe = /\b[A-Za-z0-9_]*(?:[Ii]cons|ICONS)\b[^={]*=\s*\{([\s\S]*?)\}/g;
    while ((m = iconMapObjRe.exec(content)) !== null) {
      extractStringLiterals(m[1], candidates);
    }

    // e) SERVICE_ICONS / serviceIcons.ts entries: { name: 'shower', label: '...' }
    if (file.replace(/\\/g, '/').endsWith('serviceIcons.ts')) {
      const namePropRe = /\bname\s*:\s*['"]([A-Za-z][A-Za-z0-9_]*)['"]/g;
      while ((m = namePropRe.exec(content)) !== null) {
        addCandidate(candidates, m[1]);
      }
    }
  }

  // 2. Scan actify internal components that import Icon
  const actifyDist = path.join(root, 'node_modules/actify/dist');
  const actifyFiles = walkFiles(actifyDist, new Set(['.mjs']));
  for (const file of actifyFiles) {
    const content = fs.readFileSync(file, 'utf8');
    if (!content.includes('Icon/Icon.mjs')) continue;
    const childrenRe = /children\s*:\s*["']([A-Za-z][A-Za-z0-9_]*)["']/g;
    let m: RegExpExecArray | null;
    while ((m = childrenRe.exec(content)) !== null) {
      addCandidate(candidates, m[1]);
    }
  }

  return candidates;
}

async function buildIconSubset(
  root: string,
  candidates: Set<string>
): Promise<{
  iconMap: Record<string, string>;
  subsetPath: string;
  originalBytes: number;
  subsetBytes: number;
}> {
  const fontSourcePath = path.join(root, FONT_SOURCE_REL);
  const woff2Buf = fs.readFileSync(fontSourcePath);

  const fontverter = (await import('fontverter')).default;
  const hb = await import('harfbuzzjs');
  const subsetFont = (await import('subset-font')).default;

  const ttfBuf = await fontverter.convert(woff2Buf, 'truetype');
  const blob = new hb.Blob(ttfBuf);
  const face = new hb.Face(blob, 0);
  const font = new hb.Font(face);

  // Build glyphId -> PUA Unicode codepoint lookup from the font's own cmap
  const glyphToPua = new Map<number, number>();
  for (const cp of face.collectUnicodes()) {
    if (cp >= 0xe000) {
      const gid = font.nominalGlyph(cp);
      if (gid != null && !glyphToPua.has(gid)) {
        glyphToPua.set(gid, cp);
      }
    }
  }

  const iconMap: Record<string, string> = {};
  const uniqueCodepoints = new Set<number>();

  for (const name of Array.from(candidates).sort()) {
    const buf = new hb.Buffer();
    buf.addText(name);
    buf.guessSegmentProperties();
    hb.shape(font, buf);
    const infos = buf.getGlyphInfos();
    if (infos.length === 1) {
      const gid = infos[0].codepoint;
      const pua = glyphToPua.get(gid);
      if (pua != null) {
        iconMap[name] = String.fromCodePoint(pua);
        uniqueCodepoints.add(pua);
      }
    }
  }

  const puaText = Array.from(uniqueCodepoints)
    .map((cp) => String.fromCodePoint(cp))
    .join('');

  const subsetBuf = await subsetFont(woff2Buf, puaText, {
    targetFormat: 'woff2',
  });

  const subsetPath = path.join(root, SUBSET_CACHE_REL);
  fs.mkdirSync(path.dirname(subsetPath), { recursive: true });
  fs.writeFileSync(subsetPath, subsetBuf);

  return {
    iconMap,
    subsetPath,
    originalBytes: woff2Buf.length,
    subsetBytes: subsetBuf.length,
  };
}

function generateOfflineIconModule(iconMap?: Record<string, string>): string {
  if (!iconMap) {
    return `
import React from 'react';
import clsx from 'clsx';
import styles from './icon.module.css.mjs';

const Icon = ({ className, children, fill, ...rest }) => {
  return React.createElement(
    'span',
    Object.assign({}, rest, {
      className: clsx(styles.icon, fill && styles['icon-filled'], className),
    }),
    React.createElement('i', { 'aria-hidden': 'true' }, children)
  );
};
Icon.displayName = 'Actify.Icon';
export { Icon };
`;
  }

  return `
import React from 'react';
import clsx from 'clsx';
import styles from './icon.module.css.mjs';

const ICON_MAP = ${JSON.stringify(iconMap)};

const Icon = ({ className, children, fill, ...rest }) => {
  const resolved =
    typeof children === 'string'
      ? (ICON_MAP[children.trim().toLowerCase()] ?? children)
      : children;
  return React.createElement(
    'span',
    Object.assign({}, rest, {
      className: clsx(styles.icon, fill && styles['icon-filled'], className),
    }),
    React.createElement('i', { 'aria-hidden': 'true' }, resolved)
  );
};
Icon.displayName = 'Actify.Icon';
export { Icon };
`;
}

export function materialSymbolsOffline(options: MaterialSymbolsOfflineOptions = {}): Plugin {
  const { extraIcons = [], verbose = true } = options;
  let config: ResolvedConfig;
  let buildResult: {
    iconMap: Record<string, string>;
    subsetPath: string;
    originalBytes: number;
    subsetBytes: number;
  } | null = null;

  return {
    name: 'material-symbols-offline',
    enforce: 'pre',

    config() {
      return {
        optimizeDeps: {
          esbuildOptions: {
            plugins: [
              {
                name: 'actify-offline-icon-dev',
                setup(build) {
                  build.onLoad(
                    { filter: /actify[\\/]dist[\\/]components[\\/]Icon[\\/]Icon\.mjs$/ },
                    () => ({
                      contents: generateOfflineIconModule(),
                      loader: 'js',
                    })
                  );
                },
              },
            ],
          },
        },
      };
    },

    configResolved(resolved) {
      config = resolved;
    },

    async buildStart() {
      if (config.command !== 'build') return;

      const candidates = collectCandidateIcons(config.root, extraIcons);
      buildResult = await buildIconSubset(config.root, candidates);

      if (verbose) {
        const iconCount = Object.keys(buildResult.iconMap).length;
        const origKb = (buildResult.originalBytes / 1024).toFixed(1);
        const subKb = (buildResult.subsetBytes / 1024).toFixed(1);
        console.log(
          `[material-symbols-offline] ${iconCount} icons subsetted: ${origKb} KB -> ${subKb} KB`
        );
      }
    },

    resolveId(id) {
      if (id === VIRTUAL_CSS_ID) {
        return RESOLVED_VIRTUAL_CSS_ID;
      }
      return null;
    },

    load(id) {
      const normalized = id.replace(/\\/g, '/');

      if (normalized.endsWith(ACTIFY_ICON_SUFFIX)) {
        return generateOfflineIconModule(
          config.command === 'build' ? buildResult?.iconMap : undefined
        );
      }

      if (id === RESOLVED_VIRTUAL_CSS_ID) {
        if (config.command === 'build' && buildResult) {
          const subsetUrl = buildResult.subsetPath.replace(/\\/g, '/');
          return `
@font-face {
  font-family: 'Material Symbols Outlined Variable';
  font-style: normal;
  font-display: swap;
  font-weight: 100 700;
  src: url('${subsetUrl}') format('woff2-variations');
}

:root {
  --md-icon-font: 'Material Symbols Outlined Variable';
}
`;
        }

        // Dev mode: load full local Material Symbols Outlined (with FILL axis)
        return `
@import '@fontsource-variable/material-symbols-outlined/fill.css';

:root {
  --md-icon-font: 'Material Symbols Outlined Variable';
}
`;
      }

      return null;
    },
  };
}
