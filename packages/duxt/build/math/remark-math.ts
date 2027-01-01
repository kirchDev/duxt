import type {
  CompileContext,
  Extension as FromMarkdownExtension
} from 'mdast-util-from-markdown';
import type {
  Code,
  Construct,
  Extension,
  Token,
  Tokenizer
} from 'micromark-util-types';
import {
  asciiDigit,
  markdownLineEnding,
  markdownLineEndingOrSpace,
  markdownSpace
} from 'micromark-util-character';
import { mathSource } from '../../app/lib/math-source';

const DOLLAR = 36;
const BACKSLASH = 92;
const BACKTICK = 96;

interface MathText {
  type: 'duxtMath';
  children: [];
  data?: {
    hName: 'span' | 'div';
    hProperties: Record<string, string>;
    hChildren: { type: 'text'; value: string }[];
  };
}

declare module 'mdast' {
  interface PhrasingContentMap {
    duxtMath: MathText;
  }
  interface BlockContentMap {
    duxtMath: MathText;
  }
  interface RootContentMap {
    duxtMath: MathText;
  }
}

declare module 'micromark-util-types' {
  interface TokenTypeMap {
    duxtInlineMath: 'duxtInlineMath';
    duxtDisplayMath: 'duxtDisplayMath';
    duxtMathFence: 'duxtMathFence';
    duxtMathValue: 'duxtMathValue';
  }
}

const inline: Tokenizer = function (effects, ok, nok) {
  const codeSpan = this.parser.constructs.text[BACKTICK];
  let previous: Code = null;
  let escaped = false;

  return (code) => {
    effects.enter('duxtInlineMath');
    effects.consume(code);
    return open;
  };

  function open(code: Code) {
    if (code === null || code === DOLLAR || whitespace(code)) return nok(code);
    return body(code);
  }

  function body(code: Code) {
    if (code === null) return nok(code);
    if (code === BACKTICK && !escaped && codeSpan) {
      return effects.check(codeSpan, nok, consume)(code);
    }
    if (code === DOLLAR && !escaped) {
      if (whitespace(previous)) return nok(code);
      effects.consume(code);
      return close;
    }
    return consume(code);
  }

  function consume(code: Code) {
    escaped = code === BACKSLASH && !escaped;
    previous = code;
    effects.consume(code);
    return body;
  }

  function close(code: Code) {
    if (code === DOLLAR || asciiDigit(code)) return nok(code);
    effects.exit('duxtInlineMath');
    return ok(code);
  }
};

const fence: Construct = {
  partial: true,
  tokenize(effects, ok, nok) {
    let indent = 0;
    return (code) => {
      effects.enter('duxtMathFence');
      return first(code);
    };

    function first(code: Code) {
      if (markdownSpace(code) && indent < 3) {
        indent++;
        effects.consume(code);
        return first;
      }
      if (code !== DOLLAR) return nok(code);
      effects.consume(code);
      return second;
    }

    function second(code: Code) {
      if (code !== DOLLAR) return nok(code);
      effects.consume(code);
      return tail;
    }

    function tail(code: Code) {
      if (markdownSpace(code)) {
        effects.consume(code);
        return tail;
      }
      if (code !== null && !markdownLineEnding(code)) return nok(code);
      effects.exit('duxtMathFence');
      return ok(code);
    }
  }
};

const display: Tokenizer = function (effects, ok, nok) {
  const context = this;
  return (code) => {
    effects.enter('duxtDisplayMath');
    return effects.attempt(fence, open, nok)(code);
  };

  function open(code: Code) {
    if (context.interrupt) return end(code);
    return code === null ? nok(code) : newline(code);
  }

  function newline(code: Code) {
    effects.enter('duxtMathValue');
    effects.consume(code);
    effects.exit('duxtMathValue');
    return line;
  }

  function line(code: Code) {
    if (context.parser.lazy[context.now().line]) return nok(code);
    return effects.attempt(fence, end, value)(code);
  }

  function value(code: Code) {
    if (code === null) return nok(code);
    if (markdownLineEnding(code)) return newline(code);
    effects.enter('duxtMathValue');
    return body(code);
  }

  function body(code: Code) {
    if (code === null) return nok(code);
    if (markdownLineEnding(code)) {
      effects.exit('duxtMathValue');
      return newline(code);
    }
    effects.consume(code);
    return body;
  }

  function end(code: Code) {
    effects.exit('duxtDisplayMath');
    return ok(code);
  }
};

function whitespace(code: Code) {
  return (
    markdownLineEndingOrSpace(code) ||
    (code !== null && code > 127 && /\s/u.test(String.fromCharCode(code)))
  );
}

const syntax: Extension = {
  flow: { [DOLLAR]: { tokenize: display, concrete: true } },
  text: {
    [DOLLAR]: {
      tokenize: inline,
      previous(code) {
        return (
          code !== DOLLAR || this.events.at(-1)?.[1].type === 'characterEscape'
        );
      }
    }
  }
};

function enterMath(this: CompileContext, token: Token) {
  this.enter({ type: 'duxtMath', children: [] }, token);
}

function exitMath(this: CompileContext, token: Token) {
  const node = this.stack.at(-1) as MathText;
  const source = this.sliceSerialize(token);
  node.data = {
    hName: token.type === 'duxtDisplayMath' ? 'div' : 'span',
    hProperties: { [mathSource]: source },
    hChildren: [{ type: 'text', value: source }]
  };
  this.exit(token);
}

const fromMarkdown: FromMarkdownExtension = {
  enter: { duxtInlineMath: enterMath, duxtDisplayMath: enterMath },
  exit: { duxtInlineMath: exitMath, duxtDisplayMath: exitMath }
};

interface MarkdownData {
  micromarkExtensions?: Extension[];
  fromMarkdownExtensions?: FromMarkdownExtension[];
}

export default function duxtRemarkMath(this: { data(): MarkdownData }) {
  const data = this.data();
  (data.micromarkExtensions ??= []).push(syntax);
  (data.fromMarkdownExtensions ??= []).push(fromMarkdown);
}

duxtRemarkMath.textOnly = true;
