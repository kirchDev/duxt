<script setup lang="ts">
/**
 * The install command under the hero's buttons: one command, or several with a
 * select in front.
 *
 * The choices are one more synced tab group (`app/utils/tab-sync.ts`): every
 * command is in the markup, the server shows the first, and the boot script
 * moves the selection to the reader's pick or system before anything is
 * painted. What is computed here has to follow the same rule.
 *
 * Highlighted on the SERVER for the reason the package-manager block does it
 * there: Shiki is the single biggest thing that could end up in the client
 * bundle, and a line of shell does not need it twice.
 */
const props = defineProps<{
  command: string | DuxtResolved<DuxtLandingCommand>;
}>();

const choices = computed<readonly DuxtResolved<DuxtLandingCommandChoice>[]>(
  () =>
    typeof props.command === 'string'
      ? [{ label: '', command: props.command }]
      : (props.command.choices ?? [])
);
const selectable = computed(() => choices.value.length > 1);
const sync = computed(() =>
  typeof props.command === 'string' || !selectable.value
    ? undefined
    : props.command.sync || 'install'
);

const { data: highlighted } = await useAsyncData(
  () =>
    `landing-command-${choices.value.map(({ command }) => command).join('\0')}`,
  () =>
    Promise.all(
      choices.value.map(({ command }) => highlightCode(command, 'bash'))
    ),
  { watch: [choices] }
);

const detectable = computed(() => duxtCommandsByOs(choices.value));
const detects = computed(
  () => selectable.value && Object.keys(detectable.value).length > 0
);
const os = import.meta.client
  ? duxtReaderOs(window.navigator.userAgent)
  : undefined;

// Read by the boot script, which looks at the reader's system only on a page
// that asks for it.
useHead({
  htmlAttrs: {
    [duxtDetectOsAttribute]: computed(() => (detects.value ? '' : undefined))
  }
});

const remembered = useDuxtTabSync(sync);
const active = computed({
  get: () => {
    const labels = choices.value.map(({ label }) => label);
    return (
      labels.find((label) => label === remembered.value) ??
      (os && detectable.value[os]) ??
      labels[0] ??
      ''
    );
  },
  set: (label: string) => {
    remembered.value = label;
  }
});
const current = computed(() =>
  choices.value.find(({ label }) => label === active.value)
);

const iconOf = (choice: DuxtResolved<DuxtLandingCommandChoice>) =>
  choice.icon || duxtLabelIcon(choice.label) || 'lucide:terminal';

// The icon alone is a 3.5 rem change under the reader's own cursor, which is
// exactly where they are not looking after a click. The toast is the
// confirmation; the icon is what stays for the two seconds after it.
const { copied, copy } = useDuxtCopy();
const id = useId();
</script>

<template>
  <div v-if="choices.length" class="flex justify-center">
    <div
      :data-duxt-tabs="selectable ? '' : undefined"
      :data-duxt-sync="sync"
      v-bind="selectable ? duxtOsAttributes(detectable) : {}"
      class="flex max-w-full flex-col rounded-lg border sm:flex-row"
    >
      <UiSelect v-if="selectable" v-model="active">
        <UiSelectTrigger
          :aria-label="$t('duxt.code.installWith')"
          class="h-auto shrink-0 gap-2 rounded-b-none border-0 border-b py-2.5 shadow-none sm:w-auto sm:rounded-s-lg sm:rounded-e-none sm:border-e sm:border-b-0"
        >
          <!-- Every label, for the boot script to choose from. -->
          <span
            v-for="choice in choices"
            :key="choice.label"
            :data-duxt-tab-choice="choice.label"
            :data-duxt-selected="choice.label === active ? '' : undefined"
            :class="
              choice.label === active ? 'flex items-center gap-2' : 'hidden'
            "
          >
            <DuxtTabIcon :name="iconOf(choice)" />
            <span class="truncate">{{ choice.label }}</span>
          </span>
        </UiSelectTrigger>

        <UiSelectContent>
          <UiSelectItem
            v-for="choice in choices"
            :key="choice.label"
            :value="choice.label"
          >
            <span class="flex items-center gap-2">
              <DuxtTabIcon :name="iconOf(choice)" />
              {{ choice.label }}
            </span>
          </UiSelectItem>
        </UiSelectContent>
      </UiSelect>

      <!-- A <button> around the whole command rather than an icon beside it:
           the line is not selectable text in any useful sense on a phone, and
           the target should be what the reader is looking at. -->
      <button
        type="button"
        class="group flex max-w-full min-w-0 cursor-pointer items-start gap-3 bg-muted/40 px-4 py-2.5 font-mono text-sm transition-colors hover:bg-muted"
        :class="
          selectable
            ? 'rounded-b-lg sm:flex-1 sm:rounded-s-none sm:rounded-e-lg'
            : 'rounded-lg'
        "
        :aria-label="
          copied ? $t('duxt.code.copied') : $t('duxt.code.copyCommand')
        "
        :aria-describedby="`${id}-command`"
        @click="copy(current?.command)"
      >
        <span aria-hidden="true" class="text-muted-foreground select-none"
          >$</span
        >
        <!-- A shell command does not turn round with the interface, so it
             declares its own direction and aligns to the start of THAT — which
             is the left, in either locale. -->
        <span
          :id="`${id}-command`"
          dir="ltr"
          class="min-w-0 flex-1 overflow-x-auto text-start"
        >
          <template v-for="(choice, index) in choices" :key="choice.label">
            <!-- eslint-disable-next-line vue/no-v-html -- Shiki output, built
                 from the site's own config. -->
            <span
              v-if="highlighted?.[index]"
              :data-duxt-tab-panel="choice.label"
              :data-duxt-selected="choice.label === active ? '' : undefined"
              :hidden="choice.label !== active"
              class="[&_pre]:bg-transparent!"
              v-html="highlighted[index]"
            />
            <span
              v-else
              :data-duxt-tab-panel="choice.label"
              :data-duxt-selected="choice.label === active ? '' : undefined"
              :hidden="choice.label !== active"
              class="whitespace-pre"
              >{{ choice.command }}</span
            >
          </template>
        </span>
        <Icon
          :name="copied ? 'lucide:check' : 'lucide:copy'"
          class="mt-[0.1875rem] size-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground"
        />
      </button>
    </div>
  </div>
</template>
