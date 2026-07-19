var params = {
  featureCollectionAsset: 'users/your_username/your_feature_collection',
  startDate: '2019-01-01',
  endDate: '2024-12-31',
  maxCloudPercent: 40,
  breakpointBands: ['blue', 'green', 'red', 'nir', 'swir1', 'swir2'],
  tmaskBands: ['green', 'swir1']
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
  ).float();
}

var ccdcCollection = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
  .filterBounds(region)
  .filterDate(params.startDate, params.endDate)
  .filter(ee.Filter.lte('CLOUDY_PIXEL_PERCENTAGE', params.maxCloudPercent))
  .map(prepareS2);

var ccdc = ee.Algorithms.TemporalSegmentation.Ccdc({
  collection: ccdcCollection,
  breakpointBands: params.breakpointBands,
  tmaskBands: params.tmaskBands,
  minObservations: 6,
  chiSquareProbability: 0.99,
  minNumOfYearsScaler: 1.33,
  dateFormat: 1,
  lambda: 20,
  maxIterations: 25000
});

var firstBreakpoint = ccdc.select('tBreak').arrayGet([0])
  .rename('first_breakpoint_decimal_year');
var firstChangeProbability = ccdc.select('changeProb').arrayGet([0])
  .rename('first_change_probability');

Map.centerObject(region, 8);
Map.addLayer(studyFeatures, {}, 'Study polygons');
Map.addLayer(firstBreakpoint.clip(region), {
  min: 2019,
  max: 2025,
  palette: ['0d0887', '6a00a8', 'b12a90', 'e16462', 'fca636', 'f0f921']
}, 'First CCDC breakpoint');
Map.addLayer(firstChangeProbability.clip(region), {
  min: 0,
  max: 1,
  palette: ['white', 'orange', 'red']
}, 'First CCDC change probability');

print('Sentinel-2 observations used for CCDC', ccdcCollection.size());
print('CCDC result image', ccdc);

Export.image.toDrive({
  image: firstBreakpoint.addBands(firstChangeProbability),
  description: 'sentinel2_ccdc_break_layers',
  folder: 'earthengine',
  fileNamePrefix: 'sentinel2_ccdc_break_layers',
  region: region,
  scale: 10,
  maxPixels: 1e13
});
