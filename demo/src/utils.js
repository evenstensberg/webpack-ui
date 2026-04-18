export function greet(name) {
  return `Hello, ${name}!`;
}

// Intentionally unused exports — these should appear under tree-shaking.
export function farewell(name) {
  return `Goodbye, ${name}!`;
}

export function shout(message) {
  return `${message.toUpperCase()}!!!`;
}

export const TAU = Math.PI * 2;
