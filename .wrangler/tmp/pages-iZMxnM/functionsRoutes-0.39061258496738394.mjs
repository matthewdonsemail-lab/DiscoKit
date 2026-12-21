import { onRequestPost as __api_log_call_ts_onRequestPost } from "C:\\Users\\0\\.buzz\\REPOS\\DiscoKit\\functions\\api\\log\\call.ts"
import { onRequestGet as __api_log_callback_ts_onRequestGet } from "C:\\Users\\0\\.buzz\\REPOS\\DiscoKit\\functions\\api\\log\\callback.ts"
import { onRequestGet as __api_log_signin_ts_onRequestGet } from "C:\\Users\\0\\.buzz\\REPOS\\DiscoKit\\functions\\api\\log\\signin.ts"
import { onRequestPost as __api_log_signout_ts_onRequestPost } from "C:\\Users\\0\\.buzz\\REPOS\\DiscoKit\\functions\\api\\log\\signout.ts"
import { onRequestGet as __api_log_status_ts_onRequestGet } from "C:\\Users\\0\\.buzz\\REPOS\\DiscoKit\\functions\\api\\log\\status.ts"
import { onRequestPost as __api_subq_ts_onRequestPost } from "C:\\Users\\0\\.buzz\\REPOS\\DiscoKit\\functions\\api\\subq.ts"

export const routes = [
    {
      routePath: "/api/log/call",
      mountPath: "/api/log",
      method: "POST",
      middlewares: [],
      modules: [__api_log_call_ts_onRequestPost],
    },
  {
      routePath: "/api/log/callback",
      mountPath: "/api/log",
      method: "GET",
      middlewares: [],
      modules: [__api_log_callback_ts_onRequestGet],
    },
  {
      routePath: "/api/log/signin",
      mountPath: "/api/log",
      method: "GET",
      middlewares: [],
      modules: [__api_log_signin_ts_onRequestGet],
    },
  {
      routePath: "/api/log/signout",
      mountPath: "/api/log",
      method: "POST",
      middlewares: [],
      modules: [__api_log_signout_ts_onRequestPost],
    },
  {
      routePath: "/api/log/status",
      mountPath: "/api/log",
      method: "GET",
      middlewares: [],
      modules: [__api_log_status_ts_onRequestGet],
    },
  {
      routePath: "/api/subq",
      mountPath: "/api",
      method: "POST",
      middlewares: [],
      modules: [__api_subq_ts_onRequestPost],
    },
  ]