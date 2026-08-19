import { JSX, useEffect } from "react";
import { useRoute, useNavigation } from "@react-navigation/native";
import { useAppState } from "../StateContext";
import { SheetScreenContainer } from "../SheetScreenContainer";
import { TransparentModal } from "../TransparentModal";
import { ModalPlannerPictureExportContent } from "../../pages/planner/components/modalPlannerPictureExport";
import type { IRootStackParamList } from "../types";

export function NavModalProgramImageExport(): JSX.Element {
  const { state } = useAppState();
  const navigation = useNavigation();
  const route = useRoute<{
    key: string;
    name: "programImageExportModal";
    params: IRootStackParamList["programImageExportModal"];
  }>();
  const { programId } = route.params;

  const plannerState = state.editProgramStates?.[programId];
  const program = plannerState?.current.program;

  const onClose = (): void => {
    navigation.goBack();
  };

  const shouldGoBack = !program;
  useEffect(() => {
    if (shouldGoBack) {
      navigation.goBack();
    }
  }, [shouldGoBack]);

  if (shouldGoBack || !program) {
    return <></>;
  }

  return (
    <SheetScreenContainer onClose={onClose} shouldShowClose={true}>
      <TransparentModal onClose={onClose}>
        <ModalPlannerPictureExportContent settings={state.storage.settings} program={program} onClose={onClose} />
      </TransparentModal>
    </SheetScreenContainer>
  );
}
