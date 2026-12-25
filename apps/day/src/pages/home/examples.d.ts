declare module "virtual:examples" {
  type Samples = ReturnType<typeof import("../../../build/examples").examples>;
  export const film: Samples["film"];
  export const store: Samples["store"];
  export const install: Samples["install"];
}
