<script setup lang="ts">
defineProps<{
  icon?: string;
  packageName?: string;
  sources?: { label: string; icon: string }[];
  logo?: { src: string; srcDark?: string };
  versions?: [string, string, string];
  languages?: [string, string, string, string];
}>();
</script>

<template>
  <!-- These are illustrations inside links. Nothing in them is interactive. -->
  <div
    aria-hidden="true"
    class="relative isolate grid min-h-36 grid-cols-1 place-items-center rounded-t-xl bg-radial-[ellipse_at_top] from-primary/12 to-transparent to-75% font-mono text-xs"
  >
    <div
      class="absolute inset-0 -z-10 rounded-t-xl bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-center bg-size-[1.5rem_1.5rem] opacity-60 mask-radial-from-10% mask-radial-to-75%"
    />

    <div
      v-if="icon === 'lucide:package' && packageName"
      class="w-80 max-w-[90%] rounded-lg border bg-background shadow-lg"
    >
      <div
        class="flex items-center gap-2 rounded-t-lg border-b bg-muted/50 px-4 py-2 text-muted-foreground"
      >
        <Icon name="vscode-icons:file-type-nuxt" class="size-4" />
        nuxt.config.ts
        <span class="ms-auto flex gap-1"
          ><span
            v-for="i in 3"
            :key="i"
            class="size-1.5 rounded-full bg-muted-foreground/30"
        /></span>
      </div>
      <div class="flex flex-wrap justify-center px-2 py-4 text-sm">
        <span class="text-(--duxt-cm-key)">extends</span>: [<span
          class="text-(--duxt-cm-string)"
          >'{{ packageName }}'</span
        >]<span class="ms-1 w-0.5 bg-primary" />
      </div>
    </div>

    <div
      v-else-if="icon === 'lucide:git-branch' && sources?.length"
      class="flex w-80 max-w-[90%] items-center"
    >
      <div class="grid gap-2">
        <span
          v-for="{ label, icon: name } in sources"
          :key="label"
          class="flex h-8 items-center gap-2 rounded-md border bg-background px-3 shadow-sm"
        >
          <Icon :name="name" class="size-4 text-primary" />
          {{ label }}
        </span>
      </div>
      <svg
        class="h-24 min-w-0 flex-1 stroke-primary/60"
        viewBox="0 0 100 96"
        fill="none"
        preserveAspectRatio="none"
      >
        <path
          d="M0 8 C65 8 35 48 78 48 M0 48 H100 M0 88 C65 88 35 48 78 48"
          stroke-width="1.5"
        />
        <circle cx="78" cy="48" r="3" class="fill-primary" />
      </svg>
      <span
        v-if="logo"
        class="rounded-xl border border-primary/40 bg-background p-4 shadow-lg ring-4 ring-primary/10"
      >
        <img
          :src="logo.src"
          alt=""
          class="h-5"
          :class="{ 'dark:hidden': logo.srcDark }"
        />
        <img
          v-if="logo.srcDark"
          :src="logo.srcDark"
          alt=""
          class="hidden h-5 dark:block"
        />
      </span>
    </div>

    <div
      v-else-if="icon === 'lucide:layers' && versions"
      class="flex items-center gap-2 text-muted-foreground"
    >
      <span class="rounded-md border bg-background px-3 py-1.5 shadow-sm">{{
        versions[0]
      }}</span>
      <span
        class="flex items-center gap-2 rounded-lg border border-primary/50 bg-background px-4 py-2.5 text-sm text-primary shadow-md ring-4 ring-primary/10"
      >
        <Icon name="lucide:check" class="size-4" /> {{ versions[1] }}
      </span>
      <span class="rounded-md border bg-background px-3 py-1.5 shadow-sm">{{
        versions[2]
      }}</span>
    </div>

    <div
      v-else-if="icon === 'lucide:languages' && languages"
      class="flex items-center gap-4"
    >
      <div class="grid gap-2 ps-3">
        <span
          v-for="code in languages.slice(0, 2)"
          :key="code"
          class="rounded-md border bg-background px-2 py-1 shadow-sm first:-translate-x-3"
          >{{ code }}</span
        >
      </div>
      <Icon name="lucide:globe" class="size-16 text-primary" />
      <div class="grid gap-2 pe-3">
        <span
          v-for="code in languages.slice(2)"
          :key="code"
          class="rounded-md border bg-background px-2 py-1 shadow-sm last:translate-x-3"
          >{{ code }}</span
        >
      </div>
    </div>

    <div v-else-if="icon === 'lucide:shield-check'" class="flex items-center">
      <template
        v-for="check in ['lucide:link', 'lucide:hash', 'lucide:languages']"
        :key="check"
      >
        <span
          class="relative grid size-11 place-items-center rounded-xl border bg-background shadow-sm"
        >
          <Icon :name="check" class="size-5 text-muted-foreground" />
          <span
            class="absolute end-0 -bottom-1 grid size-4 place-items-center rounded-full bg-success text-success-foreground ring-2 ring-card"
            ><Icon name="lucide:check" class="size-3"
          /></span>
        </span>
        <span class="w-6 border-t border-dashed border-primary/60" />
      </template>
      <span
        class="grid size-12 place-items-center rounded-xl border border-success/40 bg-success/10 shadow-sm"
      >
        <Icon name="lucide:shield-check" class="size-6 text-success" />
      </span>
    </div>

    <div v-else-if="icon === 'lucide:palette'" class="flex -space-x-3 px-5">
      <span
        v-for="(color, index) in [
          'bg-info',
          'bg-primary',
          'bg-success',
          'bg-warning',
          'bg-destructive'
        ]"
        :key="color"
        class="flex h-16 w-11 origin-bottom rounded-lg border bg-background p-1.5 pb-3 shadow-md"
        :style="{ transform: 'rotate(' + (index - 2) * 9 + 'deg)' }"
      >
        <span class="w-full rounded-sm" :class="color" />
      </span>
    </div>

    <div
      v-else-if="icon === 'lucide:route'"
      class="grid gap-1 rounded-lg border bg-background p-2.5 shadow-md"
    >
      <span class="flex items-center gap-2 px-2"
        ><Icon
          name="lucide:folder-open"
          class="size-4 text-muted-foreground"
        />docs</span
      >
      <div class="ms-4 grid gap-1 border-s ps-3">
        <span
          v-for="page in ['index.md', 'install.md']"
          :key="page"
          class="flex items-center gap-2 rounded px-2 py-1 text-muted-foreground last:bg-primary/15 last:pe-12 last:text-primary"
        >
          <Icon name="lucide:file-text" class="size-3.5" />{{ page }}
        </span>
      </div>
    </div>

    <div v-else-if="icon === 'lucide:bot'" class="flex items-center gap-2 px-2">
      <span
        v-for="(symbol, file) in {
          '.md': 'lucide:file-code',
          'llms.txt': 'lucide:file-text',
          MCP: 'lucide:bot'
        }"
        :key="file"
        class="flex w-18 flex-col items-center gap-2 rounded-lg border bg-background py-3 shadow-md first:rotate-[-8deg] last:rotate-[8deg] even:-translate-y-2 even:border-primary/50"
      >
        <Icon :name="symbol" class="size-5 text-primary" />{{ file }}
      </span>
    </div>
  </div>
</template>
