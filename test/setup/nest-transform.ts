import ts from 'typescript';
import type { Plugin } from 'vite';

/** Nest DI and ValidationPipe need legacy decorator metadata in test builds too. */
export function nestTransform(): Plugin {
  return {
    name: 'nestjs-typescript-metadata',
    enforce: 'pre',
    transform(source, id) {
      if (!id.endsWith('.ts') || id.includes('node_modules')) return;
      const result = ts.transpileModule(source, {
        fileName: id,
        compilerOptions: {
          target: ts.ScriptTarget.ES2023,
          module: ts.ModuleKind.ESNext,
          experimentalDecorators: true,
          emitDecoratorMetadata: true,
          esModuleInterop: true,
          sourceMap: true,
        },
      });
      return { code: result.outputText, map: result.sourceMapText };
    },
  };
}
