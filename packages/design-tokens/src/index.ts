export const colors = {
  'surface-paper': '#f4efe2',
  'surface-card': '#fffdf5',
  'text-charcoal': '#282923',
  'text-muted': '#59584f',
  'action-jade': '#345b46',
  'action-jade-hover': '#294838',
  'surface-positive': '#e4ede5',
  'feedback-missed': '#842b31',
  'surface-missed': '#f8e7e6',
  'border-subtle': '#d6cebb',
  'border-control': '#817763',
  'focus-ring': '#173e67',
} as const;

export const spacing = {
  4: 4,
  8: 8,
  12: 12,
  16: 16,
  24: 24,
  32: 32,
  48: 48,
} as const;
export const radii = { control: 8, card: 16, full: 999 } as const;
export const sizes = { 'touch-target': 44 } as const;
export const typeSizes = {
  ui: 16,
  pronunciation: 20,
  heading: 24,
  han: 80,
} as const;
export const lineHeights = { body: 1.5 } as const;
export const motion = {
  'motion-duration': 120,
  'motion-easing': 'ease-out',
} as const;
