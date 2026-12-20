// The Dispatcher sees a survey, not Python source. A review can additionally
// cite types from the verifier, but not guesses in a diff or a gate message.
const types = new Set([
  "Any",
  "Optional",
  "Union",
  "Dict",
  "List",
  "TypeVar",
  "Tuple",
  "Set",
  "Type",
  "Literal",
  "Callable",
  "Mapping",
  "MutableMapping",
  "Sequence",
  "Iterable",
  "Iterator",
  "Generator",
  "Hashable",
  "Sized",
  "Protocol",
  "Generic",
  "Self",
  "None",
  "Never",
  "NoReturn",
  "Annotated",
  "int",
  "str",
  "float",
  "bool",
  "bytes",
  "object",
  "dict",
  "list",
  "tuple",
  "set",
]);
const commands = new Set([
  "run",
  "execute",
  "install",
  "pytest",
  "tox",
  "pip",
  "pip3",
  "uv",
  "uvx",
  "git",
  "ruff",
  "bash",
  "sh",
  "curl",
  "wget",
  "sudo",
  "poetry",
  "pylint",
  "pyright",
  "pnpm",
  "npm",
]);
const words = (s: string) => s.match(/\b\w+\b/g) ?? [];
function command(text: string) {
  const lower = text.toLowerCase();
  return (
    words(lower).some((word) => commands.has(word)) ||
    /\bpython\d*\b|\.\/|\.typist\b|\$|&&|\|\||--\w/.test(lower) ||
    lower
      .split(/[;:\n]/)
      .some((part) => /^(?:ls|echo|cat|rm|cd|make|grep|chmod|touch)\b/.test(part.trimStart())) ||
    /\bmypy\b(?!\s+(?:reported|expected|found|says|error|complained|rejected)\b)/.test(lower)
  );
}
function code(text: string) {
  return (
    /`|->|=|\w\(|\bdef\s/.test(text) ||
    /\b(?:imports?|aliases|alias|docstrings?|typing|signatures?)\b/i.test(text)
  );
}

function* namedTypes(text: string) {
  for (const word of words(text)) if (types.has(word)) yield word;
  // Include project-specific names in prescriptions and generic or parameter syntax.
  const candidates = text.matchAll(/\b(?:use|prefer|return|suggest|choose|as)\s+(\w+)/gi);
  for (const [, word] of candidates) if (word && /^(?:[A-Z_]|complex$)/.test(word)) yield word;
  for (const [, word] of text.matchAll(/\w:\s*([A-Z_]\w*)(?!\w)(?!\s+\w)/g)) if (word) yield word;
  for (const match of text.matchAll(/\b\w+(?=\[)/g)) yield match[0];
}

export function noteProblem(note: string, reported?: readonly string[]) {
  const text = note.normalize("NFKC").trim();
  if (!text || text.split(/\s+/).length > 50) return "Use 1 to 50 words.";
  if (code(text)) return "Use plain prose, not code, signatures, imports, aliases or docstrings.";
  if (command(text)) return "Do not suggest commands.";
  const evidence = new Set(reported?.flatMap(words));
  for (const word of namedTypes(text)) {
    if (evidence.has(word)) continue;
    return reported ? "Only name a type reported by the Witness or mypy." : "Do not suggest types.";
  }
}
