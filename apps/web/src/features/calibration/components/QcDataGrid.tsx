import { useCallback, useMemo, useState } from 'react';
import {
  DataEditor,
  GridCellKind,
  CompactSelection,
  type GridColumn,
  type GridCell,
  type Item,
  type EditableGridCell,
  type GridSelection,
} from '@glideapps/glide-data-grid';
import { Plus, Trash, ViewGrid, PasteClipboard, ShieldCheck } from 'iconoir-react';
import {
  MAX_BATCH_SAMPLE_ROWS,
  QC_SAMPLE_TYPES,
  isParentAllowed,
  isPrepParamsRequired,
  parseSampleTypeFromSet,
  sanitizeSampleRow,
  type SampleRowState,
} from '../utils/sampleValidation';
import { gridDropdownRenderer, type DropdownCellOption } from './gridDropdownCell';
import {
  SAMPLE_GRID_THEME,
  buildAnalyteReadingHeader,
  buildBlockedTextCell,
  buildDropdownCell,
  buildSampleTypeOptions,
  extractCellNumber,
  parseNumberFromInput,
  type InputMode,
  type SignalUnit,
  type SolutionConcUnit,
  type VolumeUnit,
  type WeightUnit,
} from './sampleGridShared';

interface QcDataGridProps {
  qcRows: SampleRowState[];
  analytes: string[];
  availableParents: string[];
  totalBatchRows: number;
  unit?: SolutionConcUnit;
  weightUnit?: WeightUnit;
  volumeUnit?: VolumeUnit;
  inputMode?: InputMode;
  signalUnit?: SignalUnit;
  onChange: (updated: SampleRowState[]) => void;
  onNotice?: (message: string) => void;
}

const QC_TYPE_OPTIONS = buildSampleTypeOptions(QC_SAMPLE_TYPES);

export function QcDataGrid({
  qcRows,
  analytes,
  availableParents,
  totalBatchRows,
  unit = 'ppb',
  weightUnit = 'g',
  volumeUnit = 'mL',
  inputMode = 'raw_signal',
  signalUnit = 'cps',
  onChange,
  onNotice,
}: QcDataGridProps) {
  const [colWidths, setColWidths] = useState<Record<string, number>>({
    id: 125,
    type: 135,
    parent: 135,
    weight: 92,
    vol: 84,
    df: 68,
  });

  const [selection, setSelection] = useState<GridSelection>({
    columns: CompactSelection.empty(),
    rows: CompactSelection.empty(),
  });

  const analyteStartCol = 1;
  const typeCol = analyteStartCol + analytes.length;
  const parentCol = typeCol + 1;
  const weightCol = typeCol + 2;
  const volCol = typeCol + 3;
  const dfCol = typeCol + 4;

  const parentDropdownOptions: DropdownCellOption[] = useMemo(
    () =>
      availableParents.map((sampleId) => ({
        value: sampleId,
        label: sampleId,
        description: 'Reference sample from Sample Table',
        tone: 'neutral',
      })),
    [availableParents],
  );

  const columns: GridColumn[] = useMemo(() => {
    const cols: GridColumn[] = [{ id: 'id', title: 'Sample ID', width: colWidths.id ?? 125 }];

    analytes.forEach((analyte) => {
      const colId = `analyte_${analyte}`;
      cols.push({
        id: colId,
        title: buildAnalyteReadingHeader(analyte, inputMode, unit, signalUnit),
        width: colWidths[colId] ?? 120,
      });
    });

    cols.push(
      { id: 'type', title: 'QC Type', width: colWidths.type ?? 135 },
      { id: 'parent', title: 'Parent', width: colWidths.parent ?? 135 },
      { id: 'weight', title: `Weight (${weightUnit})`, width: colWidths.weight ?? 92 },
      { id: 'vol', title: `Vol (${volumeUnit})`, width: colWidths.vol ?? 84 },
      { id: 'df', title: 'dF', width: colWidths.df ?? 68 },
    );

    return cols;
  }, [analytes, colWidths, inputMode, signalUnit, unit, volumeUnit, weightUnit]);

  const handleColumnResize = useCallback((column: GridColumn, newSize: number) => {
    if (column.id) {
      setColWidths((prev) => ({
        ...prev,
        [column.id!]: Math.max(60, newSize),
      }));
    }
  }, []);

  const getCellContent = useCallback(
    (cell: Item): GridCell => {
      const [col, row] = cell;
      const item = qcRows[row];
      if (!item) {
        return { kind: GridCellKind.Loading, allowOverlay: false };
      }

      if (col === 0) {
        return {
          kind: GridCellKind.Text,
          data: item.id,
          displayData: item.id,
          allowOverlay: true,
          readonly: false,
        };
      }

      if (col >= analyteStartCol && col < typeCol) {
        const analyteName = analytes[col - analyteStartCol];
        const reading = analyteName ? item.readings[analyteName] : undefined;
        return {
          kind: GridCellKind.Number,
          data: reading,
          displayData: reading !== undefined ? String(reading) : '',
          allowOverlay: true,
          readonly: false,
        };
      }

      if (col === typeCol) {
        return buildDropdownCell({
          value: item.type,
          options: QC_TYPE_OPTIONS,
          ariaLabel: `Select QC type for ${item.id || `row ${row + 1}`}`,
        });
      }

      if (col === parentCol) {
        if (!isParentAllowed(item.type)) {
          return buildBlockedTextCell('--');
        }
        return buildDropdownCell({
          value: item.parent ?? '',
          options: parentDropdownOptions,
          placeholder: 'Select sample...',
          emptyMessage: 'No sample rows available in the Sample Table yet.',
          ariaLabel: `Select parent sample for ${item.id || `row ${row + 1}`}`,
          warnIfUnlisted: true,
        });
      }

      if (col === weightCol) {
        if (!isPrepParamsRequired(item.type)) {
          return buildBlockedTextCell('--');
        }
        const weight = item.weight ?? 0.2;
        return {
          kind: GridCellKind.Number,
          data: weight,
          displayData: weight.toFixed(4),
          allowOverlay: true,
          readonly: false,
        };
      }

      if (col === volCol) {
        if (!isPrepParamsRequired(item.type)) {
          return buildBlockedTextCell('--');
        }
        const vol = item.vol ?? 50;
        return {
          kind: GridCellKind.Number,
          data: vol,
          displayData: String(vol),
          allowOverlay: true,
          readonly: false,
        };
      }

      if (!isPrepParamsRequired(item.type)) {
        return buildBlockedTextCell('--');
      }
      const df = item.df ?? 1;
      return {
        kind: GridCellKind.Number,
        data: df,
        displayData: String(df),
        allowOverlay: true,
        readonly: false,
      };
    },
    [analytes, parentCol, parentDropdownOptions, qcRows, typeCol, volCol, weightCol],
  );

  const validateCell = useCallback(
    (cell: Item): boolean => {
      const [col, row] = cell;
      const target = qcRows[row];
      if (!target) return false;
      if (col === parentCol && !isParentAllowed(target.type)) {
        return false;
      }
      if (
        (col === weightCol || col === volCol || col === dfCol) &&
        !isPrepParamsRequired(target.type)
      ) {
        return false;
      }
      return true;
    },
    [dfCol, parentCol, qcRows, volCol, weightCol],
  );

  const handleCellEdited = useCallback(
    (cell: Item, newValue: EditableGridCell) => {
      const [col, row] = cell;
      const updated = [...qcRows];
      const target = updated[row];
      if (!target) return;

      if (col === 0 && newValue.kind === GridCellKind.Text) {
        updated[row] = { ...target, id: newValue.data.trim() };
      } else if (col >= analyteStartCol && col < typeCol) {
        const analyteName = analytes[col - analyteStartCol];
        if (analyteName) {
          const val = extractCellNumber(newValue, target.readings[analyteName] ?? 0, false);
          updated[row] = {
            ...target,
            readings: {
              ...target.readings,
              [analyteName]: val,
            },
          };
        }
      } else if (col === typeCol) {
        let rawType = '';
        if (newValue.kind === GridCellKind.Custom) {
          rawType = String((newValue.data as { value?: string }).value ?? '');
        } else if (newValue.kind === GridCellKind.Text) {
          rawType = newValue.data;
        }
        const nextType = parseSampleTypeFromSet(rawType, QC_SAMPLE_TYPES, target.type);
        updated[row] = sanitizeSampleRow({
          ...target,
          type: nextType,
        });
      } else if (col === parentCol) {
        if (!isParentAllowed(target.type)) {
          return;
        }
        let nextParent = '';
        if (newValue.kind === GridCellKind.Custom) {
          nextParent = String((newValue.data as { value?: string }).value ?? '').trim();
        } else if (newValue.kind === GridCellKind.Text) {
          const clean = newValue.data.trim();
          nextParent = clean === '-' || clean === '--' ? '' : clean;
        }
        updated[row] = { ...target, parent: nextParent };
      } else if (col === weightCol) {
        if (!isPrepParamsRequired(target.type)) {
          return;
        }
        updated[row] = {
          ...target,
          weight: extractCellNumber(newValue, target.weight ?? 0.2, true),
        };
      } else if (col === volCol) {
        if (!isPrepParamsRequired(target.type)) {
          return;
        }
        updated[row] = {
          ...target,
          vol: extractCellNumber(newValue, target.vol ?? 50, true),
        };
      } else if (col === dfCol) {
        if (!isPrepParamsRequired(target.type)) {
          return;
        }
        updated[row] = {
          ...target,
          df: extractCellNumber(newValue, target.df ?? 1, true),
        };
      }

      onChange(updated);
    },
    [analytes, dfCol, onChange, parentCol, qcRows, typeCol, volCol, weightCol],
  );

  const handlePaste = useCallback(
    (target: Item, values: readonly (readonly string[])[]) => {
      if (values.length === 0 || values[0]?.length === 0) return false;

      const [startCol, startRow] = target;
      const updated = [...qcRows];
      const maxQcRowsAllowed = Math.max(
        qcRows.length,
        MAX_BATCH_SAMPLE_ROWS - (totalBatchRows - qcRows.length),
      );
      let appliedRows = 0;

      values.forEach((rowVals, rOffset) => {
        const targetRow = startRow + rOffset;
        if (targetRow >= maxQcRowsAllowed) return;

        while (updated.length <= targetRow) {
          const nextIdx = updated.length + 1;
          updated.push({
            id: `QC${nextIdx}`,
            type: 'ccv',
            parent: '',
            weight: null,
            vol: null,
            df: null,
            readings: {},
          });
        }

        const rowItem: SampleRowState = {
          ...updated[targetRow]!,
          readings: { ...updated[targetRow]!.readings },
        };

        rowVals.forEach((val, cOffset) => {
          const targetCol = startCol + cOffset;
          const clean = val.trim();

          if (targetCol === 0) {
            rowItem.id = clean || rowItem.id;
          } else if (targetCol >= analyteStartCol && targetCol < typeCol) {
            const analyteName = analytes[targetCol - analyteStartCol];
            if (analyteName && clean !== '') {
              rowItem.readings[analyteName] = parseNumberFromInput(
                clean,
                rowItem.readings[analyteName] ?? 0,
                false,
              );
            }
          } else if (targetCol === typeCol) {
            rowItem.type = parseSampleTypeFromSet(clean, QC_SAMPLE_TYPES, rowItem.type);
          } else if (targetCol === parentCol) {
            if (isParentAllowed(rowItem.type)) {
              rowItem.parent = clean === '-' || clean === '--' ? '' : clean;
            }
          } else if (targetCol === weightCol) {
            if (isPrepParamsRequired(rowItem.type)) {
              rowItem.weight = parseNumberFromInput(clean, rowItem.weight ?? 0.2, true);
            }
          } else if (targetCol === volCol) {
            if (isPrepParamsRequired(rowItem.type)) {
              rowItem.vol = parseNumberFromInput(clean, rowItem.vol ?? 50, true);
            }
          } else if (targetCol === dfCol) {
            if (isPrepParamsRequired(rowItem.type)) {
              rowItem.df = parseNumberFromInput(clean, rowItem.df ?? 1, true);
            }
          }
        });

        updated[targetRow] = sanitizeSampleRow(rowItem);
        appliedRows++;
      });

      onChange(updated);

      if (onNotice) {
        onNotice(
          `Pasted ${appliedRows} QC ${appliedRows === 1 ? 'row' : 'rows'} from clipboard at row ${startRow + 1}.`,
        );
      }

      return false;
    },
    [
      analytes,
      dfCol,
      onChange,
      onNotice,
      parentCol,
      qcRows,
      totalBatchRows,
      typeCol,
      volCol,
      weightCol,
    ],
  );

  const handleAddQcRow = useCallback(() => {
    if (totalBatchRows >= MAX_BATCH_SAMPLE_ROWS) {
      onNotice?.(
        `Maximum limit of ${MAX_BATCH_SAMPLE_ROWS} combined sample and QC rows reached.`,
      );
      return;
    }

    const nextIdx = qcRows.length + 1;
    const newRow: SampleRowState = {
      id: `CCV${nextIdx}`,
      type: 'ccv',
      parent: '',
      weight: null,
      vol: null,
      df: null,
      readings: {},
    };

    onChange([...qcRows, newRow]);
  }, [onChange, onNotice, qcRows, totalBatchRows]);

  const handleDeleteSelected = useCallback(() => {
    const selectedRows = selection.rows.toArray();

    if (selectedRows.length > 0) {
      onChange(qcRows.filter((_, i) => !selectedRows.includes(i)));
      setSelection({
        columns: CompactSelection.empty(),
        rows: CompactSelection.empty(),
      });
      return;
    }

    if (selection.current) {
      const targetRow = selection.current.cell[1];
      onChange(qcRows.filter((_, i) => i !== targetRow));
    }
  }, [onChange, qcRows, selection]);

  const handleDeleteCallback = useCallback(
    (sel: GridSelection) => {
      if (sel.rows.length > 0) {
        const selectedRows = sel.rows.toArray();
        onChange(qcRows.filter((_, i) => !selectedRows.includes(i)));
        setSelection({
          columns: CompactSelection.empty(),
          rows: CompactSelection.empty(),
        });
        return true;
      }

      if (sel.current) {
        const [col, row] = sel.current.cell;
        const target = qcRows[row];
        if (!target) return false;

        if (col === parentCol) {
          if (!isParentAllowed(target.type)) return false;
          const updated = [...qcRows];
          updated[row] = { ...target, parent: '' };
          onChange(updated);
          return true;
        }

        if (col >= analyteStartCol && col < typeCol) {
          const analyteName = analytes[col - analyteStartCol];
          if (analyteName) {
            const updated = [...qcRows];
            const nextReadings = { ...target.readings };
            delete nextReadings[analyteName];
            updated[row] = { ...target, readings: nextReadings };
            onChange(updated);
            return true;
          }
        }
      }

      return false;
    },
    [analytes, onChange, parentCol, qcRows, typeCol],
  );

  const selectedRowCount = selection.rows.length;
  const activeCellDesc = useMemo(() => {
    if (selection.current) {
      const [col, row] = selection.current.cell;
      const colTitle = columns[col]?.title ?? `Column ${col + 1}`;
      return `Active Cell: Row ${row + 1}, ${colTitle}`;
    }
    return 'Select a QC cell or range';
  }, [columns, selection]);

  const readingHeaderPreview = analytes.map((a) =>
    buildAnalyteReadingHeader(a, inputMode, unit, signalUnit),
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleAddQcRow}
            disabled={totalBatchRows >= MAX_BATCH_SAMPLE_ROWS}
            className="inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 text-xs rounded-lg border border-slate-500 bg-white hover:bg-slate-50 font-medium text-slate-900 transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Add QC Row
          </button>
          <button
            type="button"
            onClick={handleDeleteSelected}
            disabled={qcRows.length === 0}
            className={`inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 text-xs rounded-lg border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
              selectedRowCount > 0
                ? 'border-red-700 bg-red-50 text-red-700 hover:bg-red-100 font-medium'
                : 'border-slate-500 bg-white hover:bg-slate-50 text-slate-800 disabled:opacity-40 disabled:cursor-not-allowed'
            }`}
          >
            <Trash className="w-3.5 h-3.5" aria-hidden="true" />
            {selectedRowCount > 0
              ? `Delete ${selectedRowCount} ${selectedRowCount === 1 ? 'Row' : 'Rows'}`
              : 'Delete Row'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-700">
          <span className="flex items-center gap-1">
            <ViewGrid className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
            {activeCellDesc}
          </span>
          <span className="text-slate-400" aria-hidden="true">
            |
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-300 text-[11px]">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
            {qcRows.length} QC {qcRows.length === 1 ? 'Row' : 'Rows'}
          </span>
        </div>
      </div>

      {qcRows.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-400 bg-slate-50 p-6 text-center space-y-3">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-slate-900">
              No quality control rows yet (Method Blank, CCV, Spike, Duplicate)
            </p>
            <p className="text-xs text-slate-700 max-w-lg mx-auto">
              Add at least 1{' '}
              <code className="font-mono text-slate-900">blank_method</code> row for blank
              correction, plus <code className="font-mono text-slate-900">ccv</code>,{' '}
              <code className="font-mono text-slate-900">spike</code>, or{' '}
              <code className="font-mono text-slate-900">duplicate</code> rows per your QC profile.
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddQcRow}
            disabled={totalBatchRows >= MAX_BATCH_SAMPLE_ROWS}
            className="inline-flex items-center gap-1.5 min-h-11 px-4 py-2 text-xs rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium transition-colors disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Add First QC Row
          </button>
        </div>
      ) : (
        <div className="w-full h-[240px] rounded-lg border border-slate-300 overflow-hidden bg-white">
          <DataEditor
            width="100%"
            height="100%"
            columns={columns}
            rows={qcRows.length}
            getCellContent={getCellContent}
            validateCell={validateCell}
            onCellEdited={handleCellEdited}
            onPaste={handlePaste}
            onRowAppended={handleAddQcRow}
            trailingRowOptions={{
              tint: true,
              hint: 'Add QC...',
              sticky: false,
            }}
            rowMarkers="both"
            getCellsForSelection={true}
            gridSelection={selection}
            onGridSelectionChange={setSelection}
            onColumnResize={handleColumnResize}
            onDelete={handleDeleteCallback}
            customRenderers={[gridDropdownRenderer]}
            theme={SAMPLE_GRID_THEME}
            editOnType={true}
            cellActivationBehavior="second-click"
            keybindings={{ downFill: true, rightFill: true }}
          />
        </div>
      )}
    </div>
  );
}
