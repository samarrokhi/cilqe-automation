'use client';

import {
  columnFilteringFeature,
  columnVisibilityFeature,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFns,
  flexRender,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  sortFns,
  tableFeatures,
  useTable,
  type ColumnDef,
  type ColumnFiltersState,
  type PaginationState,
  type RowSelectionState,
  type SortingState,
} from '@tanstack/react-table';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Columns3,
  PlusCircle,
  X,
} from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Separator } from '@/components/ui/separator';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';

export const cilqeTableFeatures = tableFeatures({
  columnFilteringFeature,
  columnVisibilityFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  filterFns,
  sortFns,
});

export type CilqeTableFeatures = typeof cilqeTableFeatures;

export interface DataTableFacetOption {
  readonly value: string;
  readonly label: string;
}

export interface DataTableFacetConfig {
  readonly id: string;
  readonly title: string;
  readonly options: readonly DataTableFacetOption[];
  readonly selected: readonly string[];
  readonly onChange: (next: string[]) => void;
}

export interface DataTableColumnConfig<TData extends object> {
  readonly id: string;
  readonly label: string;
  readonly header?: ReactNode;
  readonly accessorFn?: (row: TData) => string | number | boolean | null | undefined;
  readonly cell: (row: TData) => ReactNode;
  readonly enableSorting?: boolean;
  readonly enableHiding?: boolean;
  readonly headerClassName?: string;
  readonly cellClassName?: string;
}

export interface DataTableProps<TData extends object> {
  readonly data: readonly TData[];
  readonly columns: readonly DataTableColumnConfig<TData>[];
  readonly getRowId: (row: TData) => string;
  readonly enableRowSelection?: boolean;
  readonly renderBulkActions?: (
    selectedRows: TData[],
    clearSelection: () => void,
  ) => ReactNode;
  readonly facets?: readonly DataTableFacetConfig[];
  readonly toolbarLeft?: ReactNode;
  readonly toolbarRight?: ReactNode;
  readonly emptyState?: ReactNode;
  readonly initialSorting?: SortingState;
  readonly initialPageSize?: number;
  readonly containerTestId?: string;
  readonly rowTestId?: string;
  readonly className?: string;
}

export function DataTableFacetedFilter({
  title,
  options,
  selected,
  onChange,
}: Omit<DataTableFacetConfig, 'id'>) {
  const selectedSet = useMemo(() => new Set(selected), [selected]);

  function toggle(value: string) {
    const next = new Set(selectedSet);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    onChange([...next]);
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-[var(--ui-control-h,2rem)] border-dashed gap-1.5"
        >
          <PlusCircle className="size-3.5 text-muted-foreground" aria-hidden="true" />
          <span>{title}</span>
          {selected.length > 0 ? (
            <>
              <Separator orientation="vertical" className="mx-0.5 h-3.5" />
              <Badge variant="secondary" className="rounded-sm px-1.5 font-normal">
                {selected.length}
              </Badge>
            </>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-56 p-1.5">
        <div className="space-y-1">
          <div className="flex items-center justify-between px-2 py-1">
            <span className="text-[11px] font-semibold text-muted-foreground">{title}</span>
            {selected.length > 0 ? (
              <button
                type="button"
                onClick={() => onChange([])}
                className="inline-flex min-h-6 items-center px-1 text-[11px] font-medium text-primary hover:underline"
              >
                Clear
              </button>
            ) : null}
          </div>
          <Separator />
          <div className="max-h-60 space-y-0.5 overflow-y-auto pt-0.5">
            {options.length === 0 ? (
              <p className="px-2 py-2 text-[11px] text-muted-foreground">No options available.</p>
            ) : (
              options.map((opt) => {
                const isSelected = selectedSet.has(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => toggle(opt.value)}
                    className={cn(
                      'flex min-h-7 w-full items-center gap-2 rounded-sm px-2 py-1 text-left text-xs transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      isSelected
                        ? 'bg-accent text-accent-foreground'
                        : 'text-foreground hover:bg-muted',
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        'flex size-3.5 shrink-0 items-center justify-center rounded-[3px] border',
                        isSelected
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-input bg-background',
                      )}
                    >
                      {isSelected ? <Check className="size-2.5 stroke-[3]" /> : null}
                    </span>
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function DataTable<TData extends object>({
  data,
  columns,
  getRowId,
  enableRowSelection = false,
  renderBulkActions,
  facets = [],
  toolbarLeft,
  toolbarRight,
  emptyState,
  initialSorting = [],
  initialPageSize = 10,
  containerTestId,
  rowTestId,
  className,
}: DataTableProps<TData>) {
  const [sorting, setSorting] = useState<SortingState>(initialSorting);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [columnVisibility, setColumnVisibility] = useState<Record<string, boolean>>({});
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: initialPageSize,
  });

  const tableData = useMemo(() => [...data], [data]);

  const columnDefs = useMemo<ColumnDef<CilqeTableFeatures, TData, unknown>[]>(() => {
    const defs: ColumnDef<CilqeTableFeatures, TData, unknown>[] = [];

    if (enableRowSelection) {
      defs.push({
        id: '__select',
        enableSorting: false,
        enableHiding: false,
        header: ({ table }) => (
          <Checkbox
            aria-label="Select all rows on page"
            checked={
              table.getIsAllPageRowsSelected()
                ? true
                : table.getIsSomePageRowsSelected()
                  ? 'indeterminate'
                  : false
            }
            onCheckedChange={(value) => table.toggleAllPageRowsSelected(Boolean(value))}
          />
        ),
        cell: ({ row }) => (
          <Checkbox
            aria-label="Select row"
            checked={row.getIsSelected()}
            onCheckedChange={(value) => row.toggleSelected(Boolean(value))}
          />
        ),
      });
    }

    for (const col of columns) {
      const canSort = col.enableSorting !== false && Boolean(col.accessorFn);
      defs.push({
        id: col.id,
        accessorFn: col.accessorFn,
        enableSorting: canSort,
        enableHiding: col.enableHiding !== false,
        meta: {
          label: col.label,
          headerClassName: col.headerClassName,
          cellClassName: col.cellClassName,
        },
        header: ({ column }) => {
          const content = col.header ?? col.label;
          if (!canSort) return <span>{content}</span>;
          const dir = column.getIsSorted();
          return (
            <button
              type="button"
              onClick={() => column.toggleSorting(dir === 'asc')}
              className="inline-flex min-h-7 items-center gap-1 rounded px-1 -ml-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground transition-colors outline-none hover:bg-muted/70 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span>{content}</span>
              {dir === 'asc' ? (
                <ArrowUp className="size-3 text-primary" aria-hidden="true" />
              ) : dir === 'desc' ? (
                <ArrowDown className="size-3 text-primary" aria-hidden="true" />
              ) : (
                <ArrowUpDown className="size-3 opacity-60" aria-hidden="true" />
              )}
            </button>
          );
        },
        cell: ({ row }) => col.cell(row.original),
      });
    }

    return defs;
  }, [columns, enableRowSelection]);

  const table = useTable({
    features: cilqeTableFeatures,
    data: tableData,
    columns: columnDefs,
    getRowId,
    enableRowSelection,
    state: {
      sorting,
      columnFilters,
      columnVisibility,
      rowSelection,
      pagination,
    },
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: setRowSelection,
    onPaginationChange: setPagination,
  });

  const rows = table.getRowModel().rows;
  const selectedRows = table.getSelectedRowModel().rows.map((r) => r.original);
  const hideableColumns = table
    .getAllColumns()
    .filter((c) => c.getCanHide() && c.id !== '__select');

  const clearSelection = () => setRowSelection({});
  const hasActiveFacets = facets.some((f) => f.selected.length > 0);
  const pageCount = Math.max(1, table.getPageCount());
  const currentPage = table.state.pagination.pageIndex + 1;

  return (
    <div className={cn('space-y-3', className)}>
      {/* Toolbar */}
      {(toolbarLeft || toolbarRight || facets.length > 0 || hideableColumns.length > 0) ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {toolbarLeft}
            {facets.map((facet) => (
              <DataTableFacetedFilter
                key={facet.id}
                title={facet.title}
                options={facet.options}
                selected={facet.selected}
                onChange={facet.onChange}
              />
            ))}
            {hasActiveFacets ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  for (const f of facets) f.onChange([]);
                }}
              >
                <X className="size-3.5" aria-hidden="true" />
                Reset Filters
              </Button>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {toolbarRight}
            {hideableColumns.length > 0 ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    data-testid="data-table-columns-btn"
                    className="h-[var(--ui-control-h,2rem)] gap-1.5"
                  >
                    <Columns3 className="size-3.5" aria-hidden="true" />
                    <span>Columns</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuLabel>Toggle columns</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {hideableColumns.map((col) => {
                    const meta = col.columnDef.meta as { label?: string } | undefined;
                    return (
                      <DropdownMenuCheckboxItem
                        key={col.id}
                        checked={col.getIsVisible()}
                        onCheckedChange={(checked) => col.toggleVisibility(Boolean(checked))}
                      >
                        {meta?.label ?? col.id}
                      </DropdownMenuCheckboxItem>
                    );
                  })}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Bulk Action Bar */}
      {enableRowSelection && selectedRows.length > 0 ? (
        <div
          data-testid="data-table-bulk-bar"
          role="region"
          aria-label="Bulk selection actions"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/50 bg-accent/50 px-3.5 py-2 text-xs text-foreground"
        >
          <div className="flex items-center gap-2">
            <Badge variant="default">{selectedRows.length} selected</Badge>
            <span className="text-muted-foreground">Apply action to selected row(s)</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {renderBulkActions ? renderBulkActions(selectedRows, clearSelection) : null}
            <Button type="button" variant="ghost" size="sm" onClick={clearSelection}>
              Clear
            </Button>
          </div>
        </div>
      ) : null}

      {/* Table Surface */}
      <div
        data-testid={containerTestId}
        className="overflow-hidden rounded-lg border border-border bg-card shadow-xs"
      >
        <Table>
          <TableHeader className="bg-muted/40">
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id} className="hover:bg-transparent">
                {headerGroup.headers.map((header) => {
                  const meta = header.column.columnDef.meta as
                    | { headerClassName?: string }
                    | undefined;
                  const sortDir = header.column.getIsSorted();
                  return (
                    <TableHead
                      key={header.id}
                      aria-sort={
                        sortDir === 'asc'
                          ? 'ascending'
                          : sortDir === 'desc'
                            ? 'descending'
                            : undefined
                      }
                      className={meta?.headerClassName}
                    >
                      {header.isPlaceholder
                        ? null
                        : flexRender(header.column.columnDef.header, header.getContext())}
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={columnDefs.length}
                  className="py-10 text-center text-xs text-muted-foreground"
                >
                  {emptyState ?? 'No records match the current filters.'}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => (
                <TableRow
                  key={row.id}
                  data-testid={rowTestId}
                  data-state={row.getIsSelected() ? 'selected' : undefined}
                >
                  {row.getVisibleCells().map((cell) => {
                    const meta = cell.column.columnDef.meta as
                      | { cellClassName?: string }
                      | undefined;
                    return (
                      <TableCell key={cell.id} className={meta?.cellClassName}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Pagination */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-1 text-xs text-muted-foreground">
        <div>
          {enableRowSelection ? (
            <span>
              {selectedRows.length} of {data.length} row(s) selected
            </span>
          ) : (
            <span>Showing {rows.length} of {data.length} row(s)</span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <label htmlFor="data-table-page-size" className="text-[11px]">
              Rows per page
            </label>
            <select
              id="data-table-page-size"
              value={table.state.pagination.pageSize}
              onChange={(e) => table.setPageSize(Number(e.target.value))}
              className="h-7 min-h-7 rounded-md border border-input bg-background px-2 text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {[10, 20, 50].map((sz) => (
                <option key={sz} value={sz}>
                  {sz}
                </option>
              ))}
            </select>
          </div>

          <span className="font-mono text-[11px]">
            Page {currentPage} of {pageCount}
          </span>

          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-7"
              aria-label="First page"
              onClick={() => table.setPageIndex(0)}
              disabled={!table.getCanPreviousPage()}
            >
              <ChevronsLeft className="size-3.5" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-7"
              aria-label="Previous page"
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
            >
              <ChevronLeft className="size-3.5" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-7"
              aria-label="Next page"
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
            >
              <ChevronRight className="size-3.5" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-7"
              aria-label="Last page"
              onClick={() => table.setPageIndex(pageCount - 1)}
              disabled={!table.getCanNextPage()}
            >
              <ChevronsRight className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
