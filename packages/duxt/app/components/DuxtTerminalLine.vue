<script setup lang="ts">
import type { TerminalColor, TerminalSpan } from '@duxt/utils/terminal-ansi';
import type { TerminalLine } from '@duxt/utils/terminal-timeline';

/** One line of a written terminal session. */
defineProps<{
  line: TerminalLine;
  /** Draw the cursor behind a command that is being typed. */
  cursor?: boolean;
}>();

const TEXT: Record<TerminalColor, string> = {
  red: 'text-terminal-red',
  green: 'text-terminal-green',
  yellow: 'text-terminal-yellow',
  blue: 'text-terminal-blue',
  magenta: 'text-terminal-magenta',
  cyan: 'text-terminal-cyan',
  gray: 'text-muted-foreground'
};
const SURFACE: Record<TerminalColor | 'foreground', string> = {
  red: 'bg-terminal-red',
  green: 'bg-terminal-green',
  yellow: 'bg-terminal-yellow',
  blue: 'bg-terminal-blue',
  magenta: 'bg-terminal-magenta',
  cyan: 'bg-terminal-cyan',
  gray: 'bg-muted-foreground',
  foreground: 'bg-foreground'
};

/**
 * On a coloured background the text is always the page's background colour:
 * that pair is readable in both themes, whatever text colour was asked for.
 */
const classes = (span: TerminalSpan) => [
  span.background
    ? ['text-background', SURFACE[span.background]]
    : span.color && TEXT[span.color],
  span.bold && 'font-semibold',
  span.italic && 'italic',
  span.underline && 'underline',
  span.strike && 'line-through'
];
</script>

<template>
  <div class="relative min-h-[1.5em]">
    <template v-if="line.spans">
      <span
        v-for="(span, index) in line.spans"
        :key="index"
        :class="classes(span)"
        >{{ span.text }}</span
      >
    </template>
    <template v-else>
      <span v-if="line.prompt" class="text-muted-foreground select-none">{{
        `${line.prompt} `
      }}</span
      ><span>{{ line.command }}</span
      ><span
        v-if="cursor"
        aria-hidden="true"
        class="inline-block h-[1.2em] w-[1ch] bg-foreground/70 align-text-bottom"
      /><slot />
    </template>
  </div>
</template>
