import Router from "@bejibun/core/facades/Router";

export default Router.prefix("calc").group([
    Router.post("/", "CalcController@calc"),
]);
