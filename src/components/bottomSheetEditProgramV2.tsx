import type { JSX } from "react";
import { BottomSheetItem } from "./bottomSheetItem";
import { IconPicture } from "./icons/iconPicture";
import { IconSpinner } from "./icons/iconSpinner";
import { IconDoc2 } from "./icons/iconDoc2";

interface IProps {
  isHidden: boolean;
  isLoggedIn: boolean;
  isLoadingRevisions: boolean;
  onGenerateProgramImage: () => void;
  onExportProgramToFile: () => void;
  onLoadRevisions: () => void;
  onClose: () => void;
}

export type IBottomSheetEditProgramV2ContentProps = Omit<IProps, "isHidden">;

export function BottomSheetEditProgramV2Content(props: IBottomSheetEditProgramV2ContentProps): JSX.Element {
  return (
    <>
      <BottomSheetItem
        isFirst={true}
        name="generate-image"
        className="ls-generate-image"
        title="Generate program image"
        icon={<IconPicture />}
        description="To share it with somebody."
        onClick={props.onGenerateProgramImage}
      />
      <BottomSheetItem
        name="export-program-file"
        className="ls-export-program-file"
        title="Export program to a file"
        icon={<IconDoc2 />}
        description="A JSON file you can back up or send to somebody."
        onClick={props.onExportProgramToFile}
      />
      {props.isLoggedIn && (
        <>
          <BottomSheetItem
            name="show-program-revisions"
            className="ls-show-program-revisions"
            title="Show program versions"
            icon={props.isLoadingRevisions ? <IconSpinner width={17} height={17} /> : <IconDoc2 />}
            description="See history of changes of your program"
            onClick={props.onLoadRevisions}
          />
        </>
      )}
    </>
  );
}
