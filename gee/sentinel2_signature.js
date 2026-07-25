var params = {
  featureCollectionAsset: 'users/your_username/your_feature_collection',
  labelProperty: 'system:index',
  startDate: '2024-06-01',
  endDate: '2024-08-31',
  maxCloudPercent: 20,
  scale: 10
};

var studyFeatures = ee.FeatureCollection(params.featureCollectionAsset);
var region = studyFeatures.geometry();

function maskS2Clouds(image) {
  var qa = image.select('QA60');
  var scl = image.select('SCL');
  var cloudBitMask = 1 << 10;
  var cirrusBitMask = 1 << 11;

  var mask = qa.bitwiseAnd(cloudBitMask).eq(0)
    .and(qa.bitwiseAnd(cirrusBitMask).eq(0))
    .and(scl.neq(3))
    .and(scl.neq(8))
    .and(scl.neq(9))
    .and(scl.neq(10))
    .and(scl.neq(11));

  return image.updateMask(mask).divide(10000)
    .copyProperties(image, ['system:time_start']);
}

function prepareS2(image) {
  return maskS2Clouds(image).select(
    ['B2', 'B3', 'B4', 'B8', 'B11', 'B12'],
    ['blue', 'green', 'red', 'nir', 'swir1', 'swir2']
  );
}

var sentinel2 = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
  .filterBounds(region)
  .filterDate(params.startDate, params.endDate)
  .filter(ee.Filter.lte('CLOUDY_PIXEL_PERCENTAGE', params.maxCloudPercent))
  .map(prepareS2);

var composite = sentinel2.median().clip(region);
var ndvi = composite.normalizedDifference(['nir', 'red']).rename('ndvi');

Map.centerObject(region, 8);
Map.addLayer(composite, {
  bands: ['red', 'green', 'blue'],
  min: 0.02,
  max: 0.3
}, 'Sentinel-2 true color');
Map.addLayer(ndvi, {
  min: -0.2,
  max: 0.9,
  palette: ['8c510a', 'f6e8c3', 'c7eae5', '01665e']
}, 'NDVI');
Map.addLayer(studyFeatures, {}, 'Study polygons');

var signatureChart = ui.Chart.image.regions({
  image: composite,
  regions: studyFeatures,
  reducer: ee.Reducer.mean(),
  scale: params.scale,
  seriesProperty: params.labelProperty
}).setChartType('LineChart').setOptions({
  title: 'Sentinel-2 spectral signature by polygon',
  hAxis: {title: 'Band'},
  vAxis: {title: 'Reflectance'},
  lineWidth: 2,
  pointSize: 4
});

print('Number of Sentinel-2 scenes used', sentinel2.size());
print(signatureChart);

Export.image.toDrive({
  image: composite.addBands(ndvi),
  description: 'sentinel2_signature_composite',
  folder: 'earthengine',
  fileNamePrefix: 'sentinel2_signature_composite',
  region: region,
  scale: 10,
  maxPixels: 1e13
});
