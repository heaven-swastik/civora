# CIVORA stable version 1

## Team Studio

Open **Team studio** from the city dashboard. The full-screen workspace has an investigation team and a resident community.

The investigation team lists seven roles. Select a recorded investigation and a role to inspect its decision, evidence and uncertainty. The record indicates whether a decision came from the local model or a fixed-rule workflow. With no recorded investigation, open a resident report, verify it and start an investigation.

Resident community shows the 16 synthetic residents, their roles and current activities. Select a profile and follow the resident on the map. Names have been refreshed in the masterplan and startup preview. Existing sessions display the current names by resident ID. Historical model summaries remain as originally recorded.

## Stress testing

After an investigation produces proposals, open **Compare plans**, select a plan and run the stress test. The backend compares baseline and proposal under the same rainfall intensities. The test uses 75%, 100% and 125% of the scenario intensity, or 0, 14 and 28 mm/h for a dry scenario.

Choose a rainfall value to inspect extra travel, cut-off residents, peak depth and mobility-group results. These figures use the masterplan engine's scheduled destinations and can differ from the dashboard's separate journey observer. The range is an illustrative sensitivity experiment. It carries no probability or confidence interval.

## Field measurement check

In **Compare plans**, expand **Compare with field measurements**. Enter a source name and date, then one comma-separated row per reading in this order

    road_id, rain_mm_per_hour, measured_depth_mm, elapsed_storm_minutes

Use a road linked to a modeled drainage cell. The check accepts up to 25 readings and compares them with the baseline model. It records mean absolute error, signed bias and agreement at the pedestrian threshold. The latest check and its source are saved in the planning session.

The software cannot verify the source or quality of the readings. Independent field collection, calibration and a held-out study remain necessary. The sample used in automated tests is a fixture and has no field evidentiary value.

## Verification

Run the backend tests from the backend directory with python -m pytest -q. Run npm run build from civora. The Team Studio and resident profile were also inspected in a browser. The local model is optional for fixed-rule demonstrations.
