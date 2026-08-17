import type { JSX } from "react";
import { hydrateRoot } from "react-dom/client";
import { RollbarUtils_installInertGlobal } from "./rollbar";
import { IPageWrapperProps } from "../components/pageWrapper";
import { PageTheme_restore } from "./pageTheme";

declare let __ENV__: string;

export function HydrateUtils_hydratePage<T>(cb: (pageWrapperProps: IPageWrapperProps, data: T) => JSX.Element): void {
  RollbarUtils_installInertGlobal();
  PageTheme_restore();

  const escapedRawData = document.querySelector("#data")?.innerHTML || "{}";
  const escapedPageWrapperProps = document.querySelector("#pagewrapper")?.innerHTML || "{}";
  const parser = new DOMParser();
  const unescapedRawData = parser.parseFromString(escapedRawData, "text/html").documentElement.textContent || "{}";
  const unescapedPageWrapperProps =
    parser.parseFromString(escapedPageWrapperProps, "text/html").documentElement.textContent || "{}";
  const data = JSON.parse(unescapedRawData) as T;
  const pageWrapperProps = JSON.parse(unescapedPageWrapperProps) as IPageWrapperProps;
  hydrateRoot(document.getElementById("app")!, cb({ ...pageWrapperProps, client: window.fetch.bind(window) }, data));
}
