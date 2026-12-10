const swatches: Record<string, string> = {
  white: '#ffffff', ivory: '#f6f1e1', cream: '#f3ead2', beige: '#d9c7a3', sand: '#d8c3a0', brown: '#7a5230', coffee: '#4b3426', walnut: '#5c4033',
  grey: '#9a9a9a', gray: '#9a9a9a', silver: '#c0c0c0', charcoal: '#36454f', black: '#111111', blue: '#2f5fb3', navy: '#1f2f56', teal: '#2a8c8c',
  green: '#3f8f4f', olive: '#6b7a2f', yellow: '#e6c53a', gold: '#c9a227', orange: '#e58a2c', red: '#b3302f', pink: '#e49aac', purple: '#6c4a9e',
  cement: '#a8a8a2', stone: '#b5ab9b', marble: '#e8e6e1', wood: '#a8794a', multi: 'conic-gradient(red,orange,yellow,green,blue,purple,red)',
};

/** A CSS colour for a colour name such as "Light Grey", or '' when the name is not recognised. */
export function swatchFor(name: string): string {
  const words = name.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  for (const word of [...words].reverse()) if (swatches[word]) return swatches[word];
  return '';
}
