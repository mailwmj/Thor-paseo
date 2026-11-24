// Repo-specific oxlint rules. Each rule is its own name, so its burn-down list in .oxlintrc.json
// is one override that cannot interact with the `no-restricted-imports` burn-downs.

const PRESS_PRIMITIVE_SOURCES = new Set(["react-native", "react-native-gesture-handler"]);
const PRESS_PRIMITIVE_NAMES = new Set([
  "Pressable",
  "TouchableHighlight",
  "TouchableNativeFeedback",
  "TouchableOpacity",
  "TouchableWithoutFeedback",
]);

export const NO_RAW_PRESSABLE_MESSAGE =
  "A raw pressable has no standard press or hover feedback. Icon actions use ToolbarButton " +
  "(@/components/ui/pane-content-toolbar); rows on a menu surface use MenuItem or " +
  "ComposerTrackRow; other rows use PressHighlight (@/components/ui/press-highlight); labelled " +
  "buttons use Button. See docs/design.md §2.";

const noRawPressable = {
  create(context) {
    return {
      ImportDeclaration(node) {
        if (!PRESS_PRIMITIVE_SOURCES.has(node.source.value)) return;
        for (const specifier of node.specifiers) {
          if (
            specifier.type === "ImportSpecifier" &&
            PRESS_PRIMITIVE_NAMES.has(specifier.imported.name)
          ) {
            context.report({ node: specifier, message: NO_RAW_PRESSABLE_MESSAGE });
          }
        }
      },
    };
  },
};

// THOR(P2-49): test mocks hide Nitro's missing StyleSheet constants.
const UNISTYLES_MODULE = "react-native-unistyles";
const UNISTYLES_NAMESPACE = Symbol("Unistyles namespace");
const UNISTYLES_STYLESHEET = Symbol("Unistyles StyleSheet");
const UNSPECIFIED_STYLE_MEMBER = Symbol("Unistyles StyleSheet member without an exception key");
const STYLE_EXPRESSION_WRAPPERS = new Set([
  "ChainExpression",
  "TSAsExpression",
  "TSTypeAssertion",
  "TSNonNullExpression",
  "TSSatisfiesExpression",
]);
const NO_UNISTYLES_STYLE_SPREAD_MESSAGE =
  "Do not spread a member of react-native-unistyles StyleSheet: use an explicit plain style object " +
  "or React Native StyleSheet value. Nitro StyleSheet constants are undefined at runtime.";

// THOR(P2-50): template literals without substitutions are static module specifiers.
function staticLiteralValue(node) {
  if (node?.type === "Literal") return node.value;
  if (node?.type === "TemplateLiteral" && node.expressions.length === 0) {
    return node.quasis[0].value.cooked;
  }
}

function staticPropertyName(node, computed) {
  return computed ? staticLiteralValue(node) : propertyName(node);
}

function unistylesProperty(origin, name) {
  if (origin === UNISTYLES_NAMESPACE && name === "StyleSheet") return UNISTYLES_STYLESHEET;
  if (origin === UNISTYLES_STYLESHEET) {
    return typeof name === "string" ? name : UNSPECIFIED_STYLE_MEMBER;
  }
}

function isUnistylesMember(origin) {
  return typeof origin === "string" || origin === UNSPECIFIED_STYLE_MEMBER;
}

// THOR(P2-50): a binding can get its unistyles value from a property or a default.
function unistylesDestructuredBinding(pattern, name, origin, sourceCode, seen, memo) {
  switch (pattern?.type) {
    case "Identifier":
      return pattern.name === name ? origin : undefined;
    case "AssignmentPattern": {
      if (origin !== undefined) {
        const binding = unistylesDestructuredBinding(
          pattern.left,
          name,
          origin,
          sourceCode,
          seen,
          memo,
        );
        if (binding !== undefined) return binding;
      }
      return unistylesDestructuredBinding(
        pattern.left,
        name,
        unistylesValue(pattern.right, sourceCode, seen, memo),
        sourceCode,
        seen,
        memo,
      );
    }
    case "ArrayPattern":
      for (const element of pattern.elements) {
        const binding = unistylesDestructuredBinding(
          element,
          name,
          undefined,
          sourceCode,
          seen,
          memo,
        );
        if (binding !== undefined) return binding;
      }
      return;
    case "ObjectPattern":
      for (const property of pattern.properties) {
        if (property.type !== "Property") continue;
        const member = unistylesProperty(
          origin,
          staticPropertyName(property.key, property.computed),
        );
        const binding = unistylesDestructuredBinding(
          property.value,
          name,
          member,
          sourceCode,
          seen,
          memo,
        );
        if (binding !== undefined) return binding;
      }
  }
}

function unistylesImportedBinding(definition) {
  const { node, parent } = definition;
  if (node.type === "TSImportEqualsDeclaration") {
    if (node.importKind !== "type" && node.moduleReference.expression?.value === UNISTYLES_MODULE) {
      return UNISTYLES_NAMESPACE;
    }
    return;
  }
  if (parent.importKind === "type" || parent.source.value !== UNISTYLES_MODULE) return;
  if (node.type === "ImportNamespaceSpecifier") return UNISTYLES_NAMESPACE;
  if (node.type === "ImportSpecifier" && node.importKind !== "type") {
    return unistylesProperty(UNISTYLES_NAMESPACE, propertyName(node.imported));
  }
}

// THOR(P2-52): find the parameter pattern declaring a function parameter binding.
function parameterPattern(definition) {
  let pattern = definition.name;
  while (pattern?.parent && pattern.parent !== definition.node) {
    pattern = pattern.parent;
  }
  if (pattern?.parent !== definition.node) return;
  return pattern.type === "TSParameterProperty" ? pattern.parameter : pattern;
}

function unistylesBinding(node, sourceCode, seen, memo) {
  const definition = findDefinition(node, sourceCode);
  if (!definition) return;
  if (seen.has(definition.name)) {
    if (memo) memo.cycleHits += 1;
    return;
  }
  if (definition.type === "ImportBinding") return unistylesImportedBinding(definition);
  // THOR(P2-52): follow function parameter defaults alongside const declarations.
  const isConst = definition.type === "Variable" && definition.parent.kind === "const";
  const isParam = definition.type === "Parameter";
  if (!isConst && !isParam) return;
  const pattern = isParam ? parameterPattern(definition) : definition.node.id;
  if (!pattern) return;
  seen.add(definition.name);
  const origin = isConst ? unistylesValue(definition.node.init, sourceCode, seen, memo) : undefined;
  const binding = unistylesDestructuredBinding(pattern, node.name, origin, sourceCode, seen, memo);
  seen.delete(definition.name);
  return binding;
}

// THOR(P2-50): either branch can supply a StyleSheet member to the spread.
function unistylesBranchMember(left, right, sourceCode, seen, memo) {
  if (
    isUnistylesMember(unistylesValue(left, sourceCode, seen, memo)) ||
    isUnistylesMember(unistylesValue(right, sourceCode, seen, memo))
  ) {
    return UNSPECIFIED_STYLE_MEMBER;
  }
}

// Resolve only immutable aliases and expressions that preserve a StyleSheet member.
function unistylesValue(node, sourceCode, seen, memo) {
  if (!node) return;
  // THOR(P2-52): reuse per-file WeakMap results unless a cycle cut evaluation short.
  if (memo?.cache.has(node)) return memo.cache.get(node);
  const hitsBefore = memo?.cycleHits ?? 0;
  const value = resolveUnistylesValue(node, sourceCode, seen, memo);
  if (memo && memo.cycleHits === hitsBefore) memo.cache.set(node, value);
  return value;
}

function resolveUnistylesValue(node, sourceCode, seen, memo) {
  if (STYLE_EXPRESSION_WRAPPERS.has(node.type)) {
    return unistylesValue(node.expression, sourceCode, seen, memo);
  }
  switch (node.type) {
    case "Identifier":
      return unistylesBinding(node, sourceCode, seen, memo);
    case "MemberExpression":
      return unistylesProperty(
        unistylesValue(node.object, sourceCode, seen, memo),
        staticPropertyName(node.property, node.computed),
      );
    case "LogicalExpression":
      // For && the left operand can only be spread when falsy.
      return unistylesBranchMember(
        node.operator === "&&" ? undefined : node.left,
        node.right,
        sourceCode,
        seen,
        memo,
      );
    case "ConditionalExpression":
      return unistylesBranchMember(node.consequent, node.alternate, sourceCode, seen, memo);
    case "AwaitExpression":
      if (
        node.argument.type === "ImportExpression" &&
        staticLiteralValue(node.argument.source) === UNISTYLES_MODULE
      ) {
        return UNISTYLES_NAMESPACE;
      }
      return;
    case "CallExpression":
      if (
        node.callee.type === "Identifier" &&
        node.callee.name === "require" &&
        staticLiteralValue(node.arguments[0]) === UNISTYLES_MODULE &&
        !findDefinition(node.callee, sourceCode)
      ) {
        return UNISTYLES_NAMESPACE;
      }
  }
}

// THOR(P2-50): intentionally untracked: let/var aliases, conditional selection of a StyleSheet
// or namespace before member access, object rest destructuring, comma expressions, and
// globalThis.require.
const noUnistylesStyleSpread = {
  meta: {
    schema: [
      {
        type: "object",
        properties: {
          allow: {
            type: "object",
            additionalProperties: { type: "array", items: { type: "string" } },
          },
        },
        additionalProperties: false,
      },
    ],
  },
  create(context) {
    const filename = context.filename.replaceAll("\\", "/");
    const relativeFile = filename.split("/packages/app/")[1] ?? filename;
    const unused = [...(context.options[0]?.allow?.[relativeFile] ?? [])];
    // THOR(P2-52): memoize unistylesValue per AST node for the lifetime of this file run.
    const memo = { cache: new WeakMap(), cycleHits: 0 };
    function check(node) {
      const member = unistylesValue(node.argument, context.sourceCode, new Set(), memo);
      if (!isUnistylesMember(member)) return;
      const allowance = unused.indexOf(member);
      if (allowance !== -1) {
        unused.splice(allowance, 1);
        return;
      }
      context.report({ node, message: NO_UNISTYLES_STYLE_SPREAD_MESSAGE });
    }
    return {
      SpreadElement: check,
      JSXSpreadAttribute: check,
      "Program:exit"(node) {
        for (const key of unused) {
          context.report({
            node,
            message: `Remove the unused unistyles spread exception for ${key}.`,
          });
        }
      },
    };
  },
};

const SYNC_IO_MODULES = new Set(["fs", "node:fs", "child_process", "node:child_process"]);

function propertyName(node) {
  return node.type === "Identifier" ? node.name : node.value;
}

// THOR(P2-52): parameter initializers cannot see bindings declared in the function body.
function findDefinition(node, sourceCode) {
  for (let scope = sourceCode.getScope(node); scope; scope = scope.upper) {
    const inParams =
      scope.type === "function" &&
      scope.block.body?.range &&
      node.range?.[0] < scope.block.body.range[0];
    const definition = scope.set
      .get(node.name)
      ?.defs.find(
        (entry) => entry.isVariableDefinition && (!inParams || entry.type === "Parameter"),
      );
    if (definition) return definition;
  }
}

function isIoNamespaceImport(definition) {
  if (definition?.node.type === "TSImportEqualsDeclaration") {
    return SYNC_IO_MODULES.has(definition.node.moduleReference.expression?.value);
  }
  if (definition?.type !== "ImportBinding") return false;
  return (
    (definition.node.type !== "ImportSpecifier" ||
      propertyName(definition.node.imported) === "default") &&
    SYNC_IO_MODULES.has(definition.parent.source.value)
  );
}

// Follow only immutable namespace aliases. Resolve bindings rather than spelling so a parameter
// named `fs` is not mistaken for the imported namespace.
function isIoNamespace(node, sourceCode, seen = new Set()) {
  if (!node || seen.has(node)) return false;
  seen.add(node);
  if (node.type === "AwaitExpression") return isIoNamespace(node.argument, sourceCode, seen);
  if (node.type === "ImportExpression") return SYNC_IO_MODULES.has(node.source.value);
  if (node.type === "CallExpression") {
    return (
      node.callee.type === "Identifier" &&
      node.callee.name === "require" &&
      SYNC_IO_MODULES.has(node.arguments[0]?.value)
    );
  }
  if (node.type !== "Identifier") return false;
  const definition = findDefinition(node, sourceCode);
  if (isIoNamespaceImport(definition)) return true;
  return (
    definition?.type === "Variable" &&
    definition.parent.kind === "const" &&
    definition.node.id.type === "Identifier" &&
    isIoNamespace(definition.node.init, sourceCode, seen)
  );
}

const noSyncIo = {
  meta: {
    schema: [
      {
        type: "object",
        properties: {
          allow: {
            type: "object",
            additionalProperties: { type: "array", items: { type: "string" } },
          },
        },
        additionalProperties: false,
      },
    ],
  },
  create(context) {
    const filename = context.filename.replaceAll("\\", "/");
    const relativeFile = filename.split("/packages/server/src/")[1];
    const allowed = new Set(context.options[0]?.allow?.[relativeFile] ?? []);
    const unused = new Set(allowed);
    function check(node, name) {
      if (typeof name !== "string" || !name.endsWith("Sync")) return;
      if (allowed.has(name)) {
        unused.delete(name);
        return;
      }
      context.report({
        node,
        message: `Synchronous Node IO (${name}) blocks the daemon event loop. Use an asynchronous capability at the owning module boundary.`,
      });
    }
    return {
      "Program:exit"(node) {
        for (const name of unused) {
          context.report({ node, message: `Remove the unused sync IO exception for ${name}.` });
        }
      },
      ImportDeclaration(node) {
        if (node.importKind === "type" || !SYNC_IO_MODULES.has(node.source.value)) return;
        for (const specifier of node.specifiers) {
          if (specifier.type === "ImportSpecifier" && specifier.importKind !== "type") {
            check(specifier, propertyName(specifier.imported));
          }
        }
      },
      ExportNamedDeclaration(node) {
        if (node.exportKind === "type" || !SYNC_IO_MODULES.has(node.source?.value)) return;
        for (const specifier of node.specifiers) {
          if (specifier.exportKind !== "type") check(specifier, propertyName(specifier.local));
        }
      },
      MemberExpression(node) {
        if (node.computed && node.property.type !== "Literal") return;
        const name = propertyName(node.property);
        if (typeof name !== "string" || !name.endsWith("Sync")) return;
        if (isIoNamespace(node.object, context.sourceCode)) {
          check(node.property, name);
        }
      },
      VariableDeclarator(node) {
        if (node.id.type !== "ObjectPattern" || !isIoNamespace(node.init, context.sourceCode)) {
          return;
        }
        for (const property of node.id.properties) {
          if (property.type === "Property") check(property, propertyName(property.key));
        }
      },
    };
  },
};

export default {
  meta: { name: "paseo" },
  rules: {
    "no-raw-pressable": noRawPressable,
    "no-unistyles-style-spread": noUnistylesStyleSpread,
    "no-sync-io": noSyncIo,
  },
};
