declare module "virtual:filmed" {
  export const filmed: string[];
}
declare module "virtual:examples" {
  type Samples = ReturnType<typeof import("../../../build/examples").examples>;
  export const store: Samples["store"];
  export const install: Samples["install"];
  export const fixes: ReturnType<typeof import("../../../build/fixes").fixes>;
}
