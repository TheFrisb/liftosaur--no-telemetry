import { JSX } from "react";
import { useRoute, useNavigation } from "@react-navigation/native";
import { useAppState } from "../StateContext";
import { BottomSheetEditProgramV2Content } from "../../components/bottomSheetEditProgramV2";
import { Thunk_exportProgramToFile, Thunk_fetchRevisions } from "../../ducks/thunks";
import { Program_getProgram } from "../../models/program";
import { navigateToModal } from "../navigationService";
import type { IRootStackParamList } from "../types";
import { SheetScreenContainer } from "../SheetScreenContainer";
import { FormSheet } from "../FormSheet";

export function NavModalEditProgramMenu(): JSX.Element {
  const { state, dispatch } = useAppState();
  const navigation = useNavigation();
  const route = useRoute<{
    key: string;
    name: "editProgramMenuModal";
    params: IRootStackParamList["editProgramMenuModal"];
  }>();
  const { programId } = route.params;

  const program = Program_getProgram(state, programId);

  const onClose = (): void => {
    navigation.goBack();
  };

  const content = (
    <BottomSheetEditProgramV2Content
      isLoadingRevisions={false}
      isLoggedIn={!!state.user?.id}
      onExportProgramToFile={() => {
        if (program) {
          dispatch(Thunk_exportProgramToFile(program));
        }
        onClose();
      }}
      onGenerateProgramImage={() => {
        onClose();
        navigateToModal("programImageExportModal", { programId });
      }}
      onLoadRevisions={() => {
        dispatch(
          Thunk_fetchRevisions(programId, () => {
            onClose();
            navigateToModal("programRevisionsModal", { programId });
          })
        );
      }}
      onClose={onClose}
    />
  );
  return (
    <SheetScreenContainer onClose={onClose}>
      <FormSheet>{content}</FormSheet>
    </SheetScreenContainer>
  );
}
