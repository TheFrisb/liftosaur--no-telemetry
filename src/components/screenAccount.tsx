import { JSX, useEffect, useState } from "react";
import { View, Pressable } from "react-native";
import { Text } from "./primitives/text";
import { IDispatch } from "../ducks/types";
import {
  Thunk_logOut,
  Thunk_switchAccount,
  Thunk_deleteAccount,
  Thunk_createAccount,
  Thunk_fetchAccounts,
} from "../ducks/thunks";
import { INavCommon } from "../models/state";
import { useNavOptions } from "../navigation/useNavOptions";
import { Button } from "./button";
import { IAccount } from "../models/account";
import { AdminDebug_isDebugAccountId } from "../models/adminDebug";
import { IPartialStorage } from "../types";
import { GroupHeader } from "./groupHeader";
import { MenuItem } from "./menuItem";
import { IconDoc } from "./icons/iconDoc";
import { IconDumbbell } from "./icons/iconDumbbell";
import { LinkButton } from "./linkButton";
import { IconTrash } from "./icons/iconTrash";
import { Dialog_confirm, Dialog_prompt } from "../utils/dialog";
import { IIapActiveSubscription } from "../utils/iapAdapter";

declare let __HOST__: string;

interface IProps {
  email?: string;
  userId?: string;
  nosync?: boolean;
  storage: IPartialStorage;
  subscriptionStatus?: IIapActiveSubscription[];
  subscriptionStatusLoading?: boolean;
  ownedLifetime?: boolean;
  navCommon: INavCommon;
  dispatch: IDispatch;
}

export function ScreenAccount(props: IProps): JSX.Element {
  const [otherAccounts, setOtherAccounts] = useState<IAccount[]>([]);
  const [isOtherAccountsEditMode, setIsOtherAccountsEditMode] = useState<boolean>(false);

  const currentAccountId = props.userId || props.storage.tempUserId;
  const currentAccount: IAccount = {
    id: currentAccountId,
    email: props.email,
    name: props.storage.settings.nickname,
    numberOfPrograms: props.storage.programs?.length ?? 0,
    numberOfWorkouts: props.storage.history?.length ?? 0,
    affiliateEnabled: props.storage.settings.affiliateEnabled,
    isCurrent: true,
  };

  function refetchAccounts(): void {
    props.dispatch(
      Thunk_fetchAccounts((accounts) => {
        setOtherAccounts(accounts.filter((a) => a.id !== currentAccountId));
      })
    );
  }

  useEffect(() => {
    refetchAccounts();
  }, [currentAccountId]);

  useNavOptions({ navTitle: "Account", navHelpKey: "account" });

  return (
    <View className="px-gutter">
      <GroupHeader name="Current Account" />
      <MenuItem
        isBorderless={true}
        expandName={true}
        name={currentAccount.name ? currentAccount.name : `id: ${currentAccount.id}`}
        value={
          <View className="flex-row items-center">
            <Text className="pr-2 text-text-primary">{currentAccount.numberOfPrograms}</Text>
            <View className="pr-4">
              <IconDoc width={12} height={16} />
            </View>
            <Text className="pr-2 text-text-primary">{currentAccount.numberOfWorkouts}</Text>
            <View>
              <IconDumbbell width={28} height={19} />
            </View>
          </View>
        }
        addons={
          <View>
            {AdminDebug_isDebugAccountId(currentAccount.id) ? (
              <Text className="-mt-1 text-xs font-bold text-text-error">
                {props.nosync ? "DEBUG · sync off" : "DEBUG · sync ON (server)"}
              </Text>
            ) : null}
            {currentAccount.name ? (
              <Text className="-mt-1 text-xs text-text-secondary">{`id: ${currentAccount.id}`}</Text>
            ) : null}
          </View>
        }
      />
      <GroupHeader
        name="Other local accounts"
        topPadding={true}
        rightAddOn={
          otherAccounts.length > 0 ? (
            <LinkButton
              name="account-edit"
              onClick={() => {
                setIsOtherAccountsEditMode(!isOtherAccountsEditMode);
              }}
            >
              {isOtherAccountsEditMode ? "Finish Editing" : "Edit"}
            </LinkButton>
          ) : undefined
        }
      />
      {otherAccounts.map((account) => (
        <MenuItem
          key={account.id}
          shouldShowRightArrow={!isOtherAccountsEditMode}
          name={account.name ? account.name : `id: ${account.id}`}
          onClick={async () => {
            if (
              !isOtherAccountsEditMode &&
              (await Dialog_confirm(
                "Want to switch to this account? You WILL NOT lose your current account, you'll be able to switch back to it later."
              ))
            ) {
              props.dispatch(Thunk_switchAccount(account.id));
            }
          }}
          value={
            isOtherAccountsEditMode ? (
              <Pressable
                className="p-2 nm-account-delete-account"
                onPress={async () => {
                  const answer = await Dialog_prompt(
                    "Are you sure? All the local data for this account will be lost. The only way to restore it is from a JSON backup (Me -> \"Export data to JSON file\"). Type 'delete' to confirm."
                  );
                  if (answer?.toLocaleLowerCase() === "delete") {
                    props.dispatch(Thunk_deleteAccount(account.id, () => refetchAccounts()));
                  }
                }}
              >
                <IconTrash />
              </Pressable>
            ) : (
              <View className="flex-row items-center">
                <Text className="pr-2 text-text-primary">{account.numberOfPrograms}</Text>
                <View className="pr-4">
                  <IconDoc width={12} height={16} />
                </View>
                <Text className="pr-2 text-text-primary">{account.numberOfWorkouts}</Text>
                <View>
                  <IconDumbbell width={28} height={19} />
                </View>
              </View>
            )
          }
          expandName={true}
          addons={
            <View>
              {AdminDebug_isDebugAccountId(account.id) ? (
                <Text className="-mt-1 text-xs font-bold text-text-error">DEBUG · sync off</Text>
              ) : null}
              {account.name ? <Text className="-mt-1 text-xs text-text-secondary">{`id: ${account.id}`}</Text> : null}
              {account.email && account.email !== "noemail@example.com" && (
                <Text className="text-xs text-text-secondary">
                  Was logged in as <Text className="text-sm font-bold text-text-secondary">{account.email}</Text>
                </Text>
              )}
            </View>
          }
        />
      ))}
      <LinkButton
        name="local-account-create"
        onClick={async () => {
          if (
            await Dialog_confirm(
              "Want to create a new local account? You WILL NOT lose your current account, you'll be able to switch back to it later."
            )
          ) {
            props.dispatch(Thunk_createAccount());
          }
        }}
      >
        Create New Local Account
      </LinkButton>
      <GroupHeader name="Delete current account" topPadding={true} />
      <View>
        <Button
          name="account-delete"
          kind="red"
          className="mt-4 ls-delete-account"
          onClick={async () => {
            const answer = await Dialog_prompt(
              "Are you sure? All the local data for this account will be lost. The only way to restore it is from a JSON backup (Me -> \"Export data to JSON file\"). Type 'delete' to confirm."
            );
            if (answer?.toLocaleLowerCase() === "delete") {
              props.dispatch(
                Thunk_logOut(() => {
                  props.dispatch(Thunk_deleteAccount(currentAccount.id));
                  props.dispatch(Thunk_createAccount());
                })
              );
            }
          }}
        >
          Delete Current Local Account
        </Button>
      </View>
    </View>
  );
}
