-- The alerts follow from the forecast, the crop and its stage: the API works them out on
-- each read, like the advice on the soil. Nothing was ever written in this table.
DROP TABLE "weather_alerts";
DROP TYPE "weather_alert_type";
