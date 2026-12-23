\getenv worker_password ORVEX_WORKER_PASSWORD
CREATE ROLE local_worker LOGIN PASSWORD :'worker_password' IN ROLE orvex_worker;
\getenv app_password ORVEX_APP_PASSWORD
\getenv auth_password ORVEX_AUTH_PASSWORD
CREATE ROLE local_app LOGIN PASSWORD :'app_password' IN ROLE orvex_app;
CREATE ROLE local_auth LOGIN PASSWORD :'auth_password' IN ROLE orvex_auth;
