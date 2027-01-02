// What Turbopack makes of an imported .svg: a component. SVGR without its optimizer, which drags outdated packages
// in: the files are kept clean instead. White is the colour of the game's drawings, it becomes that of the text.
import { transform } from '@svgr/core';
import jsx from '@svgr/plugin-jsx';

const options = {
  plugins: [jsx],
  jsxRuntime: 'automatic',
  dimensions: false,
  replaceAttrValues: { '#fff': 'currentColor', '#ffffff': 'currentColor' },
};

export default function svgLoader(source) {
  const done = this.async();
  transform(source, options, { filePath: this.resourcePath }).then((code) => done(null, code), done);
}
