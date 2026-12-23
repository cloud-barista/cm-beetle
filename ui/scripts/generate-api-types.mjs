import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import swagger2openapi from 'swagger2openapi';
import openapiTS, { astToString } from 'openapi-typescript';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const uiRoot = path.resolve(__dirname, '..');
const swaggerPath = path.resolve(uiRoot, '..', 'api', 'swagger.yaml');
const outputPath = path.resolve(uiRoot, 'src', 'types', 'generated', 'beetle.ts');

async function main() {
  const { openapi } = await swagger2openapi.convertFile(swaggerPath, {
    patch: true,
    warnOnly: true,
  });

  const ast = await openapiTS(openapi, {
    alphabetize: true,
    exportType: true,
  });

  const banner = [
    '/*',
    ' * Code generated from api/swagger.yaml by scripts/generate-api-types.mjs.',
    ' * Do not edit manually. Run `npm run gen:api-types` inside ui/ to regenerate.',
    ' */',
    '',
  ].join('\n');

  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, banner + astToString(ast), 'utf8');
  console.log(`Generated ${path.relative(uiRoot, outputPath)} from ${path.relative(uiRoot, swaggerPath)}`);
}

main().catch((err) => {
  console.error('Failed to generate OpenAPI types:', err);
  process.exit(1);
});
