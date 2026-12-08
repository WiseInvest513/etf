import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const unmeasuredSize = { width: 0, height: 1 };

function ChartContainer(props) {
  // Keep the SVG empty until ResizeObserver supplies the actual width.
  return <ResponsiveContainer initialDimension={unmeasuredSize} {...props} />;
}

const chartComponents = {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer: ChartContainer,
  Tooltip,
  XAxis,
  YAxis,
};

export default function ChartRenderer({ children }) {
  return children(chartComponents);
}
