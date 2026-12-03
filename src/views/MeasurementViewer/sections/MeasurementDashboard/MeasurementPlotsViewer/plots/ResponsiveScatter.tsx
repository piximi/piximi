import { useMemo, useRef } from "react";

import { ResponsiveScatterPlot } from "@nivo/scatterplot";

import { useTheme } from "@mui/material";

import { usePreferredNivoTheme } from "hooks";

import { formatString } from "utils/stringUtils";
import { adjustHexLightness } from "utils/colorUtils";

import type {
  ChartConfig,
  ParsedMeasurementData,
} from "@MeasurementViewer/types";

type ScatterPoint = {
  id: number;
  x: number;
  y: number;
  /** Rounded size-feature value, used only to scale the node. */
  z?: number;
  /** Unrounded size-feature value, for the tooltip. */
  sizeValue?: number;
  imageName: string;
};

type ScatterGroup = {
  id: string;
  data: ScatterPoint[];
};

const MARGIN = { top: 60, right: 140, bottom: 70, left: 90 };
// nivo's TooltipWrapper offset between the point and the tooltip
const TOOLTIP_OFFSET = 14;

const formatLabel = (feature: string) =>
  formatString(feature, undefined, "first-word");

const formatValue = (value: number | string) => {
  if (typeof value === "number")
    return value.toLocaleString(undefined, { maximumSignificantDigits: 4 });
  else {
    const asNumber = Number(value);
    if (!Number.isNaN(asNumber))
      return asNumber.toLocaleString(undefined, {
        maximumSignificantDigits: 4,
      });
    else return value;
  }
};

export const ResponsiveScatter = ({
  chartConfig,
  measurementData,
  thingIds,
}: {
  chartConfig: ChartConfig;
  measurementData: ParsedMeasurementData;
  thingIds: string[];
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const muiTheme = useTheme();
  const activeSerieRef = useRef<string | number | null>(null);
  const updateOpacities = () => {
    const circles = containerRef.current?.querySelectorAll(
      "circle[data-serie-id]",
    );
    if (!circles) return;
    circles.forEach((circle) => {
      const el = circle as SVGCircleElement;
      const serieId = el.getAttribute("data-serie-id");
      el.style.opacity =
        activeSerieRef.current && serieId !== String(activeSerieRef.current)
          ? "0.15"
          : "1";
    });
  };

  const theme = usePreferredNivoTheme();
  const { minSize, maxSize, formattedData } = useMemo(() => {
    const { "x-axis": xAxis, "y-axis": yAxis, size, color } = chartConfig;
    if (!xAxis || !yAxis)
      return { minSize: undefined, maxSize: undefined, formattedData: [] };
    const scatterGroups: Record<string, ScatterGroup> = {};
    let minSize = Infinity;
    let maxSize = 0;

    thingIds
      .map((thingId) => measurementData[thingId])
      .forEach((thing) => {
        const xData =
          xAxis === "timepoint" ? thing.timepoint : thing.measurements[xAxis];

        const yData = thing.measurements[yAxis];
        if (!Number.isFinite(xData) || !Number.isFinite(yData)) return;

        const groupName = color ? thing[color] : "measurements";
        if (!(groupName in scatterGroups)) {
          scatterGroups[groupName] = {
            id: groupName,
            data: [],
          };
        }
        let nodeSize: number | undefined = undefined;
        const sizeValue =
          size && Number.isFinite(thing.measurements[size])
            ? thing.measurements[size]
            : undefined;
        if (sizeValue !== undefined) {
          nodeSize = Math.round(sizeValue);

          if (nodeSize < minSize) {
            minSize = nodeSize;
          }
          if (nodeSize > maxSize) {
            maxSize = nodeSize;
          }
        }
        scatterGroups[groupName].data.push({
          id: scatterGroups[groupName].data.length,
          x: xData,
          y: yData,
          z: nodeSize,
          sizeValue,
          imageName: thing.imageName,
        });
      });

    return {
      minSize,
      maxSize,
      formattedData: Object.values(scatterGroups),
    };
  }, [chartConfig, measurementData, thingIds]);

  return chartConfig["x-axis"] && chartConfig["y-axis"] ? (
    <div ref={containerRef} style={{ width: "100%", height: "100%" }}>
      <ResponsiveScatterPlot<ScatterPoint>
        animate={false}
        theme={theme}
        colors={{ scheme: chartConfig.colorTheme }}
        data={formattedData}
        onMouseMove={(node) => {
          if (activeSerieRef.current !== node.serieId) {
            activeSerieRef.current = node.serieId;
            updateOpacities();
          }
          updateOpacities();
        }}
        onMouseLeave={() => {
          activeSerieRef.current = null;
          updateOpacities();
        }}
        margin={MARGIN}
        xScale={{ type: "linear", min: 0, max: "auto" }}
        xFormat=">-.2f"
        yScale={{ type: "linear", min: 0, max: "auto" }}
        yFormat=">-.2f"
        blendMode="normal"
        axisTop={null}
        axisRight={null}
        axisBottom={{
          tickSize: 5,
          tickPadding: 5,
          tickRotation: 0,
          legend: formatString(chartConfig["x-axis"]!, undefined, "first-word"),
          legendPosition: "middle",
          legendOffset: 50,
          truncateTickAt: 0,
        }}
        axisLeft={{
          tickSize: 5,
          tickPadding: 5,
          tickRotation: 0,
          legend: formatString(chartConfig["y-axis"]!, undefined, "first-word"),
          legendPosition: "middle",
          legendOffset: -60,
          truncateTickAt: 0,
        }}
        legends={[
          {
            anchor: "bottom-right",
            direction: "column",
            justify: false,
            translateX: 130,
            translateY: 0,
            itemWidth: 120,
            itemHeight: 12,
            itemsSpacing: 5,
            itemDirection: "left-to-right",
            symbolSize: 12,
            symbolShape: "circle",
            effects: [
              {
                on: "hover",
                style: {
                  itemOpacity: 1,
                },
              },
            ],
          },
        ]}
        nodeSize={
          chartConfig.size
            ? { key: "data.z", values: [minSize!, maxSize!], sizes: [9, 32] }
            : undefined
        }
        nodeComponent={({ node, blendMode }) => (
          <circle
            data-serie-id={node.serieId}
            cx={node.x}
            cy={node.y}
            r={node.size / 2}
            fill={node.color}
            stroke={adjustHexLightness(node.color, 50)}
            style={{
              mixBlendMode: blendMode,

              transition: "opacity 0.2s ease",
            }}
          />
        )}
        useMesh={true}
        tooltip={({ node }) => {
          // node.y is measured from the plot area, so add the top margin
          // to compare against the container's height
          const flipBelow =
            node.y + MARGIN.top < (containerRef.current?.clientHeight ?? 0) / 2;
          return (
            <div
              style={{
                display: "flex",
                width: "max-content",
                maxWidth: "200px",
                overflowWrap: "break-word",
                flexDirection: "column",
                gap: "0.25rem",
                background: muiTheme.palette.background.default,
                border: "1px solid var(--mui-palette-text-primary)",
                borderRadius: muiTheme.shape.borderRadius,
                padding: "9px 12px",
                zIndex: 999999,
                fontSize: muiTheme.typography.body2.fontSize,
                transform: flipBelow
                  ? `translateY(calc(100% + ${2 * TOOLTIP_OFFSET}px))`
                  : undefined,
              }}
            >
              <div>
                Image: <strong>{node.data.imageName}</strong>
              </div>
              <div>
                {formatLabel(chartConfig["x-axis"]!)}:{" "}
                <strong>{formatValue(node.formattedX)}</strong>
              </div>
              <div>
                {formatLabel(chartConfig["y-axis"]!)}:{" "}
                <strong>{formatValue(node.formattedY)}</strong>
              </div>
              {chartConfig.size && node.data.sizeValue !== undefined && (
                <div>
                  {formatLabel(chartConfig.size)}:{" "}
                  <strong>{formatValue(node.data.sizeValue)}</strong>
                </div>
              )}
              {chartConfig.color && (
                <div>
                  {formatLabel(chartConfig.color)}:{" "}
                  <strong>{node.serieId}</strong>
                </div>
              )}
            </div>
          );
        }}
      />
    </div>
  ) : (
    <></>
  );
};
