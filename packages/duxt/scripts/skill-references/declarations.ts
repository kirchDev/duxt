import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import ts from 'typescript';
import { parse } from 'vue/compiler-sfc';

export interface Field {
  name: string;
  type: string;
  required: boolean;
  default?: string;
}

const printer = ts.createPrinter({ removeComments: true });

export function code(value: string) {
  const delimiter = '`'.repeat(
    Math.max(0, ...[...value.matchAll(/`+/g)].map(([run]) => run.length)) + 1
  );
  const padded =
    value.startsWith('`') || value.endsWith('`') ? ` ${value} ` : value;
  return delimiter + padded + delimiter;
}

function printed(node: ts.Node) {
  return printer
    .printNode(ts.EmitHint.Unspecified, node, node.getSourceFile())
    .trim()
    .replace(/\s*\n\s*/g, ' ');
}

function properties(nodes: ts.NodeArray<ts.TypeElement>): Field[] {
  return nodes.map((node) => {
    if (
      !ts.isPropertySignature(node) ||
      !node.type ||
      !ts.isIdentifier(node.name)
    ) {
      throw new Error(
        `${node.getSourceFile().fileName}: unsupported declaration member ${node.getText()}`
      );
    }
    return {
      name: node.name.text,
      type: printed(node.type),
      required: !node.questionToken
    };
  });
}

function source(file: string, text = readFileSync(file, 'utf8')) {
  return ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS
  );
}

function collect<T extends ts.Node>(
  node: ts.Node,
  isMatch: (value: ts.Node) => value is T
) {
  const results: T[] = [];
  function visit(value: ts.Node) {
    if (isMatch(value)) results.push(value);
    ts.forEachChild(value, visit);
  }
  visit(node);
  return results;
}

export function declarations(layer: string) {
  const file = source(join(layer, 'app/types/duxt.d.ts'));
  const declarations = collect(
    file,
    (node): node is ts.InterfaceDeclaration | ts.TypeAliasDeclaration =>
      ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)
  );
  const byName = new Map(declarations.map((node) => [node.name.text, node]));
  function get(name: string) {
    const node = byName.get(name);
    if (!node) throw new Error(`${file.fileName}: missing declaration ${name}`);
    return node;
  }
  return {
    fields(name: string) {
      const node = get(name);
      if (!ts.isInterfaceDeclaration(node) || node.heritageClauses)
        throw new Error(`${file.fileName}: unsupported shape for ${name}`);
      return properties(node.members);
    },
    shapes(names: string[]) {
      return names
        .map((name) =>
          printer.printNode(ts.EmitHint.Unspecified, get(name), file).trim()
        )
        .join('\n\n');
    }
  };
}

function objectEntries(object: ts.ObjectLiteralExpression) {
  return object.properties.map((property) => {
    if (
      !ts.isPropertyAssignment(property) ||
      !(ts.isIdentifier(property.name) || ts.isStringLiteral(property.name))
    ) {
      throw new Error(
        `${object.getSourceFile().fileName}: unsupported object member ${property.getText()}`
      );
    }
    return [property.name.text, property.initializer] as const;
  });
}

function defaultText(node: ts.Expression): string {
  // Vue calls factory defaults for arrays and objects.
  if (ts.isArrowFunction(node) && !ts.isBlock(node.body)) {
    return printed(
      ts.isParenthesizedExpression(node.body) ? node.body.expression : node.body
    );
  }
  return printed(node);
}

interface Component {
  name: string;
  props: Field[];
  slots: string[];
  relatedTypes: string[];
}

// These files provide the renderer for ordinary Markdown or for Duxt's own
// reference pages. Authors use Markdown for those elements.
const internal = new Set([
  'ChangelogGroup',
  'ChangelogReleases',
  'DevtoolsPanel'
]);

function inspectComponent(
  file: string,
  componentRoot: string,
  visited = new Set<string>()
): Omit<Component, 'name'> {
  if (visited.has(file)) throw new Error(`${file}: cyclic component wrapper`);
  visited.add(file);
  const { descriptor, errors } = parse(readFileSync(file, 'utf8'), {
    filename: file
  });
  if (errors.length) throw new Error(`${file}: ${errors.join(', ')}`);
  const { script, scriptSetup, template } = descriptor;

  if (script && !scriptSetup) {
    const module = source(file, script.content);
    const exported = module.statements.find(ts.isExportAssignment)?.expression;
    const wrapped = module.statements.find(
      (statement): statement is ts.ImportDeclaration =>
        ts.isImportDeclaration(statement) &&
        exported !== undefined &&
        ts.isIdentifier(exported) &&
        statement.importClause?.name?.text === exported.text
    );
    const specifier = wrapped?.moduleSpecifier;
    if (
      !specifier ||
      !ts.isStringLiteral(specifier) ||
      !specifier.text.startsWith('.')
    ) {
      throw new Error(`${file}: unsupported MDC component wrapper`);
    }
    const target = resolve(dirname(file), specifier.text);
    if (!target.startsWith(componentRoot + sep) || !target.endsWith('.vue')) {
      throw new Error(`${file}: wrapper must reference a local core component`);
    }
    return inspectComponent(target, componentRoot, visited);
  }

  const module = source(file, scriptSetup?.content ?? '');
  const calls = collect(module, ts.isCallExpression);
  const propsCall = calls.find(
    (call) => call.expression.getText() === 'defineProps'
  );
  const propType = propsCall?.typeArguments?.[0];
  if (
    propsCall &&
    (!propType || !ts.isTypeLiteralNode(propType) || propsCall.arguments.length)
  ) {
    throw new Error(`${file}: unsupported defineProps declaration`);
  }
  const props =
    propType && ts.isTypeLiteralNode(propType)
      ? properties(propType.members)
      : [];
  const defaultsCall = calls.find(
    (call) => call.expression.getText() === 'withDefaults'
  );
  const defaultObject = defaultsCall?.arguments[1];
  if (
    defaultsCall &&
    (!defaultObject || !ts.isObjectLiteralExpression(defaultObject))
  ) {
    throw new Error(`${file}: unsupported withDefaults declaration`);
  }
  const defaults = new Map(
    defaultObject && ts.isObjectLiteralExpression(defaultObject)
      ? objectEntries(defaultObject)
      : []
  );
  for (const [name, value] of defaults) {
    const field = props.find((prop) => prop.name === name);
    if (!field) throw new Error(`${file}: default for undeclared prop ${name}`);
    field.default = defaultText(value);
  }
  for (const field of props) {
    if (!field.required && field.type === 'boolean') field.default ??= 'false';
  }

  // The parsed template AST excludes comments and includes nested slot outlets.
  const slotNames = new Set<string>();
  function visit(value: unknown) {
    if (!value || typeof value !== 'object') return;
    if (
      'tag' in value &&
      value.tag === 'slot' &&
      'props' in value &&
      Array.isArray(value.props)
    ) {
      const name = value.props.find((prop) => prop.name === 'name');
      if (value.props.some((prop) => prop.arg?.content === 'name')) {
        throw new Error(
          `${file}: dynamic slot name requires a reference reader update`
        );
      }
      slotNames.add(name?.value?.content ?? 'default');
    }
    if ('children' in value && Array.isArray(value.children))
      value.children.forEach(visit);
  }
  visit(template?.ast);
  const slotBindings = collect(module, ts.isVariableDeclaration)
    .filter(
      (node) =>
        node.initializer &&
        ts.isCallExpression(node.initializer) &&
        node.initializer.expression.getText() === 'useSlots'
    )
    .map((node) => node.name.getText());
  for (const access of collect(module, ts.isPropertyAccessExpression)) {
    if (slotBindings.includes(access.expression.getText()))
      slotNames.add(access.name.text);
  }
  const localTypes = module.statements.filter(
    (node) => ts.isTypeAliasDeclaration(node) || ts.isInterfaceDeclaration(node)
  );
  const relatedTypes = localTypes
    .filter((node) =>
      props.some((prop) =>
        new RegExp(`\\b${node.name.text}\\b`).test(prop.type)
      )
    )
    .map((node) => printed(node));
  return { props, slots: [...slotNames], relatedTypes };
}

export function mdcComponents(layer: string): Component[] {
  const root = join(layer, 'app/components');
  const content = join(root, 'content');
  return readdirSync(content)
    .sort()
    .flatMap((file) => {
      if (!file.endsWith('.vue')) return [];
      const name = file.slice(0, -4);
      if (internal.has(name) || name.startsWith('Prose')) return [];
      return [
        {
          name: name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase(),
          ...inspectComponent(join(content, file), root)
        }
      ];
    });
}

export function stringConstant(file: string, name: string) {
  const module = source(file);
  const node = collect(module, ts.isVariableDeclaration).find(
    (declaration) => declaration.name.getText() === name
  );
  if (!node?.initializer || !ts.isStringLiteral(node.initializer)) {
    throw new Error(`${file}: missing string constant ${name}`);
  }
  return node.initializer.text;
}

export function landingRuntime(layer: string) {
  const pageFile = join(layer, 'app/pages/index.vue');
  const index = readFileSync(pageFile, 'utf8');
  const layout = index.match(
    /\(root\.layout \?\? root\.meta\?\.layout\) === '([^']+)'/
  )?.[1];
  const deployment = index.match(/duxt\.deployment === '([^']+)'/)?.[1];
  if (
    !layout ||
    !deployment ||
    !index.includes("root.extension === 'md'") ||
    !index.includes('!source.prefix && !source.generated') ||
    !index.includes('sourcesForRoute(')
  ) {
    throw new Error(`${pageFile}: review the changed Markdown home selection`);
  }

  const configuredFile = join(
    layer,
    'app/components/DuxtConfiguredLanding.vue'
  );
  const configured = readFileSync(configuredFile, 'utf8');
  const headline = configured.match(/:headline="([^"]+)"/)?.[1];
  if (!headline?.startsWith('landing?.headline ?? ')) {
    throw new Error(`${configuredFile}: review the changed headline fallback`);
  }
  return { layout, deployment, headlineFallback: headline.split(' ?? ')[1]! };
}
