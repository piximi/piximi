import { useEffect, useLayoutEffect, useMemo, useState } from "react";

import { useSelector } from "react-redux";

import { selectTileSize } from "store/applicationSettings/selectors";

import { DEFAULT_GRID_ITEM_WIDTH, GRID_GAP } from "utils/constants";

const computeGridLayout = (
  gridWidth: number,
  numItems: number,
  scaleFactor: number,
) => {
  let calculatedColumnWidth = DEFAULT_GRID_ITEM_WIDTH * scaleFactor + GRID_GAP;
  if (calculatedColumnWidth > gridWidth) {
    calculatedColumnWidth = gridWidth;
  }

  const maxNumColumns = Math.floor(gridWidth / calculatedColumnWidth);

  const numColumns = numItems > maxNumColumns ? maxNumColumns : numItems;

  const columnWidth = numColumns > 0 ? gridWidth / numColumns : 0;

  const rowHeight = numColumns > 0 ? calculatedColumnWidth : 0;

  const numVirtualRows = numColumns > 0 ? Math.ceil(numItems / numColumns) : 0;

  return {
    columnWidth,
    rowHeight,
    numColumns,
    numRows: numVirtualRows,
  };
};

export function useGridLayout(itemCount: number) {
  const scaleFactor = useSelector(selectTileSize);
  const [size, setSize] = useState({ gridWidth: 0, gridHeight: 0 });
  const [gridNode, setGridNode] = useState<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    gridNode?.style.setProperty("--item-size", `${220 * scaleFactor}px`);
  }, [gridNode, scaleFactor]);

  useEffect(() => {
    if (!gridNode) return;
    const observer = new ResizeObserver(([entry]) =>
      setSize({
        gridWidth: entry.contentRect.width,
        gridHeight: entry.contentRect.height,
      }),
    );
    observer.observe(gridNode);
    return () => observer.disconnect();
  }, [gridNode]);

  const layout = useMemo(
    () => computeGridLayout(size.gridWidth, itemCount, scaleFactor),
    [size.gridWidth, itemCount, scaleFactor],
  );
  return { gridRef: setGridNode, scaleFactor, ...layout, ...size };
}
