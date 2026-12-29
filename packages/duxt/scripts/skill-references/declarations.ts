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
    shapes(names: string[], followDependencies = false) {
      const included = new Set(names);
      if (followDependencies) {
        for (const name of included) {
          const references = collect(
            get(name),
            (
              node
            ): node is ts.TypeReferenceNode | ts.ExpressionWithTypeArguments =>
              ts.isTypeReferenceNode(node) ||
              ts.isExpressionWithTypeArguments(node)
          );
          for (const reference of references) {
            const dependency = (
              ts.isTypeReferenceNode(reference)
                ? reference.typeName
                : reference.expression
            ).getText();
            if (byName.has(dependency)) included.add(dependency);
          }
        }
      }
      return [...included]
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
  terminal?: { inputTypes: string[]; notes: string[] };
}

// These files provide the renderer for ordinary Markdown or for Duxt's own
// reference pages. Authors use Markdown for those elements.
const internal = new Set([
  'ChangelogGroup',
  'ChangelogReleases',
  'DevtoolsPanel'
]);

function terminalInput(
  module: ts.SourceFile,
  propType: ts.TypeLiteralNode | undefined,
  props: Field[]
) {
  // Vue needs the runtime prop validator to accept an array. The assertion
  // where the component hands steps to the player supplies its element type.
  const steps = props.find((prop) => prop.name === 'steps');
  const assertion = collect(module, ts.isAsExpression).find(
    (node) => printed(node.expression) === '(props.steps ?? [])'
  );
  const input = assertion?.type;
  if (
    !steps ||
    steps.type !== 'object[]' ||
    !input ||
    !ts.isArrayTypeNode(input) ||
    !ts.isTypeReferenceNode(input.elementType) ||
    input.elementType.typeName.getText() !== 'DuxtResolved' ||
    input.elementType.typeArguments?.length !== 1
  ) {
    throw new Error(
      module.fileName + ': review the changed terminal steps input'
    );
  }
  const step = input.elementType.typeArguments[0]!;
  if (!ts.isTypeReferenceNode(step) || !ts.isIdentifier(step.typeName)) {
    throw new Error(module.fileName + ': unsupported terminal step type');
  }
  steps.type = printed(input);

  const notes = (propType?.members ?? []).flatMap((prop) =>
    ts
      .getJSDocCommentsAndTags(prop)
      .filter(ts.isJSDoc)
      .flatMap(({ comment }) =>
        typeof comment === 'string' && prop.name
          ? [code(prop.name.getText()) + ' — ' + comment]
          : []
      )
  );
  return {
    inputTypes: [input.elementType.typeName.getText(), step.typeName.text],
    notes
  };
}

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
    // A wrapper exports a copy: `const component = { ...X } as typeof X`.
    const copy = collect(module, ts.isVariableDeclaration).find(
      ({ name }) => name.getText() === exported?.getText()
    )?.initializer;
    const literal = copy && ts.isAsExpression(copy) ? copy.expression : copy;
    const spread =
      literal &&
      ts.isObjectLiteralExpression(literal) &&
      literal.properties.length === 1
        ? literal.properties[0]
        : undefined;
    const wrapped = module.statements.find(
      (statement): statement is ts.ImportDeclaration =>
        ts.isImportDeclaration(statement) &&
        spread !== undefined &&
        ts.isSpreadAssignment(spread) &&
        statement.importClause?.name?.text === spread.expression.getText()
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
  const terminal =
    file === join(componentRoot, 'content/Terminal.vue')
      ? terminalInput(
          module,
          propType && ts.isTypeLiteralNode(propType) ? propType : undefined,
          props
        )
      : undefined;
  return { props, slots: [...slotNames], relatedTypes, terminal };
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

// These expressions use Nuxt auto-imports. A changed condition needs a
// reference update before the generator can describe the new rule.
function requireInitializer(
  module: ts.SourceFile,
  name: string,
  expected: string
) {
  const declaration = collect(module, ts.isVariableDeclaration).find(
    (node) => node.name.getText() === name
  );
  const template = source('expected.ts', 'const value = ' + expected);
  const initializer = collect(template, ts.isVariableDeclaration)[0]!
    .initializer!;
  if (
    !declaration?.initializer ||
    printed(declaration.initializer) !== printed(initializer)
  ) {
    throw new Error(
      module.fileName +
        ': review the changed ' +
        name +
        ' rule in the skill reference'
    );
  }
}

export function verifyBreadcrumbBinding(layer: string) {
  const file = join(layer, 'app/components/DuxtDocsPage.vue');
  const script = parse(readFileSync(file, 'utf8')).descriptor.scriptSetup;
  const module = source(file, script?.content);
  const controls = collect(module, ts.isVariableDeclaration).find(
    (node) => node.name.getText() === 'controls'
  );
  const call =
    controls?.initializer &&
    collect(controls.initializer, ts.isCallExpression).find(
      (node) => node.expression.getText() === 'duxtPageControls'
    );
  const site = call?.arguments[1];
  const breadcrumb =
    site &&
    ts.isObjectLiteralExpression(site) &&
    site.properties.findLast((property) => {
      const name = property.name;
      return (
        ts.isSpreadAssignment(property) ||
        (name &&
          (ts.isIdentifier(name) || ts.isStringLiteral(name)) &&
          name.text === 'breadcrumb')
      );
    });
  if (
    !breadcrumb ||
    !ts.isPropertyAssignment(breadcrumb) ||
    printed(breadcrumb.initializer) !== 'duxt.breadcrumb'
  ) {
    throw new Error(
      `${file}: review the changed breadcrumb binding in the skill reference`
    );
  }
}

export function landingRuntime(layer: string) {
  const pageFile = join(layer, 'app/pages/index.vue');
  const index = readFileSync(pageFile, 'utf8');
  const layout = index.match(
    /\(root\.layout \?\? root\.meta\?\.layout\) === '([^']+)'/
  )?.[1];
  const deployment = index.match(/duxt\.deployment === '([^']+)'/)?.[1];
  if (!layout || !deployment)
    throw new Error(pageFile + ': review the changed Markdown home selection');

  const indexScript = source(
    pageFile,
    parse(index).descriptor.scriptSetup?.content
  );
  requireInitializer(
    indexScript,
    'sources',
    '(duxt.resolvedSources ?? []).filter((source) => !source.prefix && !source.generated)'
  );
  requireInitializer(
    indexScript,
    'chain',
    "sourcesForRoute('/', locale.value, sources, fallbackLocale.value as DuxtFallbackLocale | undefined)"
  );
  requireInitializer(
    indexScript,
    'landing',
    `roots.find((root: PageCollectionItemBase & { layout?: string }) =>
      root.extension === 'md' &&
      (duxt.deployment === '${deployment}' ||
        (root.layout ?? root.meta?.layout) === '${layout}')
    )`
  );

  const model = source(
    join(layer, 'app/composables/useDuxtConfiguredLanding.ts')
  );
  requireInitializer(
    model,
    'demoTabs',
    `computed<readonly DuxtResolved<DuxtDemoTab>[]>(() => {
      const tabs = landing.value?.demo?.tabs;
      if (tabs?.length) return tabs;
      const preview = landing.value?.preview;
      const to = preview?.to && preview.to !== '/' ? preview.to : firstSection.value;
      return [{ label: t('duxt.defaults.landing.preview'), to }];
    })`
  );
  requireInitializer(
    model,
    'poster',
    'computed(() => landing.value?.demo?.tabs?.length ? undefined : landing.value?.preview)'
  );
  const seo = source(join(layer, 'app/composables/useDuxtLandingSeo.ts'));
  requireInitializer(
    seo,
    'title',
    '() => page?.value?.seo?.title || page?.value?.title || duxt.title'
  );
  requireInitializer(
    seo,
    'description',
    '() => page?.value?.seo?.description || page?.value?.description || duxt.landing?.description'
  );

  const configuredFile = join(
    layer,
    'app/components/DuxtConfiguredLanding.vue'
  );
  const configured = readFileSync(configuredFile, 'utf8');
  const headline = configured.match(/:headline="([^"]+)"/)?.[1];
  if (
    !headline?.startsWith('landing?.headline ?? ') ||
    !configured.includes(':tabs="demoTabs"') ||
    !configured.includes(':poster="poster"')
  ) {
    throw new Error(
      `${configuredFile}: review the changed hero or demo bindings`
    );
  }
  return { layout, deployment, headlineFallback: headline.split(' ?? ')[1]! };
}
