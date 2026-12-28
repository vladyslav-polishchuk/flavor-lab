<script setup lang="ts" generic="T extends Record<string, any>">
// Lightweight, reusable table with click-to-sort headers and a slot per column.
// Filtering is intentionally left to the parent (pass already-filtered `rows`);
// this component only owns column layout, sort state, and empty rendering.
export type SortValue = string | number | boolean | null | undefined

export interface DataTableColumn<Row> {
  key: string
  label: string
  sortable?: boolean
  align?: 'left' | 'right' | 'center'
  headerClass?: string
  cellClass?: string
  // How to derive the value used for sorting (defaults to `row[key]`).
  sortAccessor?: (row: Row) => SortValue
}

const props = withDefaults(
  defineProps<{
    columns: DataTableColumn<T>[]
    rows: T[]
    rowKey?: string
    initialSortKey?: string
    initialSortDir?: 'asc' | 'desc'
    emptyText?: string
  }>(),
  {
    rowKey: 'id',
    initialSortKey: undefined,
    initialSortDir: 'asc',
    emptyText: '',
  },
)

const sortKey = ref<string | null>(props.initialSortKey ?? null)
const sortDir = ref<'asc' | 'desc'>(props.initialSortDir)

function toggleSort(col: DataTableColumn<T>) {
  if (!col.sortable) return
  if (sortKey.value === col.key) {
    sortDir.value = sortDir.value === 'asc' ? 'desc' : 'asc'
  } else {
    sortKey.value = col.key
    sortDir.value = 'asc'
  }
}

function sortValue(col: DataTableColumn<T>, row: T): SortValue {
  return col.sortAccessor ? col.sortAccessor(row) : (row[col.key] as SortValue)
}

const sortedRows = computed<T[]>(() => {
  const key = sortKey.value
  if (!key) return props.rows
  const col = props.columns.find((c) => c.key === key)
  if (!col) return props.rows
  const dir = sortDir.value
  return [...props.rows].sort((a, b) => {
    const va = sortValue(col, a)
    const vb = sortValue(col, b)
    const aEmpty = va === null || va === undefined || va === ''
    const bEmpty = vb === null || vb === undefined || vb === ''
    // Empty/null values always sort last, regardless of direction.
    if (aEmpty || bEmpty) return aEmpty === bEmpty ? 0 : aEmpty ? 1 : -1
    const r =
      typeof va === 'number' && typeof vb === 'number'
        ? va - vb
        : String(va).localeCompare(String(vb))
    return dir === 'asc' ? r : -r
  })
})

function alignClass(col: DataTableColumn<T>): string {
  return col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'
}

function ariaSort(col: DataTableColumn<T>): 'ascending' | 'descending' | 'none' {
  if (sortKey.value !== col.key) return 'none'
  return sortDir.value === 'asc' ? 'ascending' : 'descending'
}
</script>

<template>
  <div class="card overflow-x-auto p-0">
    <table class="min-w-full divide-y divide-slate-100 text-sm">
      <thead class="bg-slate-50">
        <tr>
          <th
            v-for="col in columns"
            :key="col.key"
            scope="col"
            :aria-sort="ariaSort(col)"
            :class="[
              'whitespace-nowrap px-4 py-2.5 font-medium text-slate-500',
              alignClass(col),
              col.headerClass,
            ]"
          >
            <button
              v-if="col.sortable"
              type="button"
              class="inline-flex items-center gap-1 rounded hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              @click="toggleSort(col)"
            >
              <span>{{ col.label }}</span>
              <span v-if="sortKey === col.key" class="text-emerald-600">{{
                sortDir === 'asc' ? '▲' : '▼'
              }}</span>
              <span v-else class="text-slate-300">↕</span>
            </button>
            <span v-else>{{ col.label }}</span>
          </th>
        </tr>
      </thead>
      <tbody class="divide-y divide-slate-100">
        <tr v-if="sortedRows.length === 0">
          <td :colspan="columns.length" class="px-4 py-8 text-center text-slate-500">
            {{ emptyText }}
          </td>
        </tr>
        <tr v-for="row in sortedRows" :key="row[rowKey]" class="hover:bg-slate-50/60">
          <td
            v-for="col in columns"
            :key="col.key"
            :class="['px-4 py-2.5 align-middle', alignClass(col), col.cellClass]"
          >
            <slot :name="`cell-${col.key}`" :row="row" :value="row[col.key]">
              {{ row[col.key] }}
            </slot>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
