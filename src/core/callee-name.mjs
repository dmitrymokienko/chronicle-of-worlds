import ts from "typescript";

/**
 * @param {import('typescript').CallExpression} node
 * @returns {string | null}
 */
export function getCalleeName(node) {
  if (ts.isIdentifier(node.expression)) {
    return node.expression.text;
  }
  if (ts.isPropertyAccessExpression(node.expression)) {
    return getPropertyAccessBaseName(node.expression);
  }
  if (ts.isCallExpression(node.expression)) {
    return getCalleeName(node.expression);
  }
  return null;
}

/**
 * @param {import('typescript').PropertyAccessExpression} node
 * @returns {string | null}
 */
function getPropertyAccessBaseName(node) {
  if (ts.isIdentifier(node.expression)) {
    return `${node.expression.text}.${node.name.text}`;
  }
  if (ts.isPropertyAccessExpression(node.expression)) {
    const base = getPropertyAccessBaseName(node.expression);
    return base ? `${base}.${node.name.text}` : null;
  }
  if (ts.isCallExpression(node.expression)) {
    const callee = getCalleeName(node.expression);
    return callee ? `${callee}.${node.name.text}` : null;
  }
  return null;
}
