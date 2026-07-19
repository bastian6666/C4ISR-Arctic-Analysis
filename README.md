# C4ISR-Arctic-Analysis

Google Earth Engine starter scripts for:

- pulling Sentinel-2 imagery over a user-supplied polygon FeatureCollection
- charting a spectral signature for the region
- pairing Sentinel-2 with Landsat thermal data for land surface temperature (LST)
- running CCDC change detection

## Files

- `/home/runner/work/C4ISR-Arctic-Analysis/C4ISR-Arctic-Analysis/gee/sentinel2_signature.js`
- `/home/runner/work/C4ISR-Arctic-Analysis/C4ISR-Arctic-Analysis/gee/lst_workflow.js`
- `/home/runner/work/C4ISR-Arctic-Analysis/C4ISR-Arctic-Analysis/gee/ccdc_sentinel2.js`

## How to use

1. Open the Google Earth Engine code editor.
2. Copy the script you need into a new Earth Engine script.
3. Replace `users/your_username/your_feature_collection` with your uploaded FeatureCollection asset ID.
4. If your label field is not `system:index`, update `labelProperty` in the script.
5. Adjust dates and export settings for your study period.

## Important note about LST

Sentinel-2 does **not** include a thermal band, so it cannot produce LST by itself.  
The provided LST workflow uses:

- Sentinel-2 for high-resolution surface reflectance and NDVI
- Landsat 8/9 Collection 2 Level 2 for the thermal LST layer

This gives you a practical Earth Engine workflow for studying LST over the same polygon region.