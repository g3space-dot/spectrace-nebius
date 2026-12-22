#!/usr/bin/env node
/**
 * SpecTrace CLI Runner
 *
 * Usage:
 *   node src/cli.mjs --preset healthcare-baa --format md
 *   node src/cli.mjs --file path/to/spec.txt --format json
 */

import fs from 'node:fs';
import { getPresetById, SPEC_PRESETS } from './fixtures.mjs';
import { renderMarkdownReport, runSpecTraceAudit } from './pipeline.mjs';

function parseArgs(argv) {
  const args = { preset: 'healthcare-baa', file: null, format: 'md', mode: null, noTavily: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--preset' && argv[i + 1]) args.preset = argv[++i];
    else if (a === '--file' && argv[i + 1]) args.file = argv[++i];
    else if (a === '--format' && argv[i + 1]) args.format = argv[++i];
    else if (a === '--mode' && argv[i + 1]) args.mode = argv[++i];
    else if (a === '--no-tavily') args.noTavily = true;
    else if (a === '--list-presets') args.listPresets = true;
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.listPresets) {
    for (const p of SPEC_PRESETS) {
      console.log(`${p.id}\t${p.title} (${p.domain})`);
    }
    return;
  }

  let input;
  if (args.file) {
    const specText = fs.readFileSync(args.file, 'utf8');
    input = {
      title: args.file,
      specText,
      mode: args.mode || undefined,
      enableTavily: !args.noTavily,
    };
  } else {
    const preset = getPresetById(args.preset);
    if (!preset) {
      console.error(`Unknown preset "${args.preset}". Available: ${SPEC_PRESETS.map((p) => p.id).join(', ')}`);
      process.exit(1);
    }
    input = {
      title: preset.title,
      specText: preset.specText,
      exhibitTitle: preset.exhibitTitle,
      exhibitDataUrl: preset.exhibitDataUrl,
      exhibitAnnotations: preset.exhibitAnnotations,
      mode: args.mode || undefined,
      enableTavily: !args.noTavily,
    };
  }

  const report = await runSpecTraceAudit(input);
  if (args.format.toLowerCase() === 'json') {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(renderMarkdownReport(report));
  }
}

main().catch((err) => {
  console.error(`[SpecTrace CLI Error] ${err.message}`);
  process.exit(1);
});
