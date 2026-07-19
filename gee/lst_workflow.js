var params = {
  featureCollectionAsset: 'users/your_username/your_feature_collection',
  labelProperty: 'system:index',
  startDate: '2024-06-01',
  endDate: '2024-08-31',
  maxCloudPercent: 20,
  scale: 30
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

function prepareLandsatLST(image) {
  var qaPixel = image.select('QA_PIXEL');
  var mask = qaPixel.bitwiseAnd(1 << 3).eq(0)
    .and(qaPixel.bitwiseAnd(1 << 4).eq(0))
    .and(qaPixel.bitwiseAnd(1 << 5).eq(0))
    .and(image.select('QA_RADSAT').eq(0));

  var lstCelsius = image.select('ST_B10')
    .multiply(0.00341802)
    .add(149.0)
    .subtract(273.15)
    .rename('lst_c');

  return lstCelsius.updateMask(mask)
    .copyProperties(image, ['system:time_start']);
}

var sentinel2 = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
  .filterBounds(region)
  .filterDate(params.startDate, params.endDate)
  .filter(ee.Filter.lte('CLOUDY_PIXEL_PERCENTAGE', params.maxCloudPercent))
  .map(prepareS2);

var landsat = ee.ImageCollection('LANDSAT/LC08/C02/T1_L2')
  .merge(ee.ImageCollection('LANDSAT/LC09/C02/T1_L2'))
  .filterBounds(region)
  .filterDate(params.startDate, params.endDate)
  .map(prepareLandsatLST);

var s2Composite = sentinel2.median().clip(region);
var ndvi = s2Composite.normalizedDifference(['nir', 'red']).rename('ndvi');
var lst = landsat.median().clip(region);

var analysisImage = s2Composite.addBands(ndvi).addBands(lst);

var zonalStats = analysisImage.select(['ndvi', 'lst_c']).reduceRegions({
  collection: studyFeatures,
  reducer: ee.Reducer.mean().combine({
    reducer2: ee.Reducer.minMax(),
    sharedInputs: true
  }),
  scale: params.scale
});

Map.centerObject(region, 8);
Map.addLayer(s2Composite, {
  bands: ['red', 'green', 'blue'],
  min: 0.02,
  max: 0.3
}, 'Sentinel-2 true color');
Map.addLayer(ndvi, {
  min: -0.2,
  max: 0.9,
  palette: ['8B4513', 'FFFF00', '008000']
}, 'NDVI');
Map.addLayer(lst, {
  min: -10,
  max: 35,
  palette: ['313695', '74add1', 'ffffbf', 'f46d43', 'a50026']
}, 'LST (C)');
Map.addLayer(studyFeatures, {}, 'Study polygons');

print('Sentinel-2 scenes used for reflectance', sentinel2.size());
print('Landsat scenes used for LST', landsat.size());
print('Zonal LST and NDVI statistics', zonalStats);
print(ui.Chart.feature.byFeature({
  features: zonalStats,
  xProperty: params.labelProperty,
  yProperties: ['ndvi_mean', 'lst_c_mean']
}).setChartType('ColumnChart').setOptions({
  title: 'Mean NDVI and LST by polygon',
  hAxis: {title: 'Polygon'},
  vAxis: {title: 'Value'}
}));

Export.table.toDrive({
  collection: zonalStats,
  description: 'lst_zonal_stats',
  folder: 'earthengine',
  fileFormat: 'CSV'
});

Export.image.toDrive({
  image: analysisImage,
  description: 'sentinel2_landsat_lst_stack',
  folder: 'earthengine',
  fileNamePrefix: 'sentinel2_landsat_lst_stack',
  region: region,
  scale: 30,
  maxPixels: 1e13
});
