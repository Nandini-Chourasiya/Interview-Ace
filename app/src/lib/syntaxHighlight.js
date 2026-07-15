// Dependency-free syntax highlighter for the collaborative code pad.
// Produces HTML with <span class="tok-*"> wrappers in a single left-to-right
// pass, so tokens never overlap. Everything not matched is HTML-escaped and
// emitted verbatim, preserving whitespace/indentation for the editor overlay.
//
// Intentionally lightweight (no CodeMirror/Monaco/Prism dependency): the pad
// needs readable highlighting, not a full language server.

const KEYWORDS = {
  javascript: ["abstract", "arguments", "async", "await", "break", "case", "catch", "class", "const", "continue", "debugger", "default", "delete", "do", "else", "export", "extends", "false", "finally", "for", "from", "function", "get", "if", "implements", "import", "in", "instanceof", "let", "new", "null", "of", "return", "set", "static", "super", "switch", "this", "throw", "true", "try", "typeof", "undefined", "var", "void", "while", "with", "yield"],
  python: ["and", "as", "assert", "async", "await", "break", "class", "continue", "def", "del", "elif", "else", "except", "False", "finally", "for", "from", "global", "if", "import", "in", "is", "lambda", "None", "nonlocal", "not", "or", "pass", "raise", "return", "self", "True", "try", "while", "with", "yield"],
  java: ["abstract", "boolean", "break", "byte", "case", "catch", "char", "class", "const", "continue", "default", "do", "double", "else", "enum", "extends", "final", "finally", "float", "for", "if", "implements", "import", "instanceof", "int", "interface", "long", "native", "new", "null", "package", "private", "protected", "public", "record", "return", "short", "static", "super", "switch", "synchronized", "this", "throw", "throws", "transient", "true", "false", "try", "var", "void", "volatile", "while"],
  go: ["break", "case", "chan", "const", "continue", "default", "defer", "else", "fallthrough", "for", "func", "go", "goto", "if", "import", "interface", "map", "package", "range", "return", "select", "struct", "switch", "type", "var", "nil", "true", "false", "string", "int", "bool", "error"],
  cpp: ["auto", "bool", "break", "case", "catch", "char", "class", "const", "constexpr", "continue", "default", "delete", "do", "double", "else", "enum", "explicit", "extern", "false", "float", "for", "friend", "goto", "if", "inline", "int", "long", "namespace", "new", "nullptr", "operator", "private", "protected", "public", "return", "short", "signed", "sizeof", "static", "struct", "switch", "template", "this", "throw", "true", "try", "typedef", "typename", "union", "unsigned", "using", "virtual", "void", "volatile", "while"],
};

// Map a display language name (e.g. "C++", "TypeScript") to a keyword set key.
function langKey(language) {
  const l = String(language || "").toLowerCase();
  if (l.includes("python")) return "python";
  if (l.includes("java") && !l.includes("script")) return "java";
  if (l === "go" || l.includes("golang")) return "go";
  if (l.includes("c++") || l === "cpp") return "cpp";
  return "javascript"; // JavaScript + TypeScript share this set
}

function escapeHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/**
 * @param {string} code
 * @param {string} language display name
 * @returns {string} highlighted HTML (safe: all text is escaped)
 */
export function highlightCode(code, language) {
  if (!code) return "";
  const key = langKey(language);
  const keywords = new Set(KEYWORDS[key]);
  const isPython = key === "python";

  const lineComment = isPython ? "#[^\\n]*" : "\\/\\/[^\\n]*";
  const blockComment = isPython ? "" : "\\/\\*[\\s\\S]*?\\*\\/|";
  const strings = "\"(?:\\\\.|[^\"\\\\])*\"|'(?:\\\\.|[^'\\\\])*'|`(?:\\\\.|[^`\\\\])*`";
  const number = "\\b\\d[\\d_]*(?:\\.\\d+)?(?:[eE][+-]?\\d+)?\\b";
  const ident = "[A-Za-z_$][A-Za-z0-9_$]*";
  const master = new RegExp(`(${blockComment}${lineComment})|(${strings})|(${number})|(${ident})`, "g");

  let out = "";
  let last = 0;
  let m;
  while ((m = master.exec(code)) !== null) {
    out += escapeHtml(code.slice(last, m.index));
    if (m[1]) out += `<span class="tok-comment">${escapeHtml(m[1])}</span>`;
    else if (m[2]) out += `<span class="tok-string">${escapeHtml(m[2])}</span>`;
    else if (m[3]) out += `<span class="tok-number">${escapeHtml(m[3])}</span>`;
    else if (m[4]) {
      out += keywords.has(m[4])
        ? `<span class="tok-keyword">${escapeHtml(m[4])}</span>`
        : escapeHtml(m[4]);
    }
    last = master.lastIndex;
  }
  out += escapeHtml(code.slice(last));
  return out;
}
