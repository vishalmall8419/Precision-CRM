import ReactApexChart from 'react-apexcharts';
// Thin wrapper so every chart shares theme colors and sizing. `options.chart` is merged, not replaced.
export default function Chart({ type = 'area', series, categories, height = 280, colors = ['#7F24E3', '#3AB37E', '#FFA200', '#E41E07', '#0DCAF0'], options = {} }) {
  const { chart, xaxis, ...rest } = options; const radial = ['donut', 'pie', 'radialBar'].includes(type); // these have no x-axis
  return (
    <ReactApexChart type={type} height={height} series={series}
      options={{ chart: { toolbar: { show: false }, fontFamily: 'Golos Text, sans-serif', animations: { enabled: false }, ...chart }, colors, dataLabels: { enabled: false }, stroke: { curve: 'smooth', width: 2 }, ...(radial ? {} : { xaxis: { categories, ...xaxis }, grid: { borderColor: '#eef0f3' } }), legend: { position: 'top' }, ...rest }} />
  );
}
