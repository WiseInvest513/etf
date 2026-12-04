import { fileURLToPath } from 'node:url';

const prototypePages = fileURLToPath(new URL('./Pages.jsx', import.meta.url));

// The shared local server shows the latest tools and learning work at their
// normal URLs, including SPA navigation from another page. Production exports
// remain untouched: the standard build does not apply this development plugin.
export function toolsLearningPreview({ includeBuild = false } = {}) {
  return {
    name: 'tools-learning-preview',
    enforce: 'pre',
    ...(includeBuild ? {} : { apply: 'serve' }),
    resolveId(source, importer) {
      if (source === './platform/PlatformPages.jsx' && importer?.split('?')[0].endsWith('/src/App.jsx')) {
        return prototypePages;
      }
    },
  };
}
