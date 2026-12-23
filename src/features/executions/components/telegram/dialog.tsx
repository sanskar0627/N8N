"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ReplyIcon } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
} from "@/components/ui/form";
import { getCredentialTypeForNode } from "@/features/credentials/config";
import {
  CredentialField,
  type CredentialForm,
} from "@/features/editor/components/credential-field";
import { SetupHelp } from "@/features/editor/components/setup-help";
import { StepForm } from "@/features/editor/components/step-form";
import { TemplateField } from "@/features/editor/components/template-field";
import { VariableNameField } from "@/features/editor/components/variable-name-field";
import { useEditor } from "@/features/editor/context";
import {
  refineStep,
  type StepDialogProps,
} from "@/features/editor/lib/step-form";
import { NodeType } from "@/generated/prisma/enums";
import { TELEGRAM_CONFIG } from "./config";
import { FindChat } from "./find-chat";
import { type TelegramFormValues, telegramFormSchema } from "./schema";

const ANSWER_CHAT = "{{telegram.chatId}}";

export const TelegramDialog = ({
  node,
  groups,
  takenNames,
  defaultVariableName,
  onClose,
}: StepDialogProps) => {
  const data = node.data as Partial<TelegramFormValues>;
  const canAnswer = groups.some(({ variables }) =>
    variables.some(({ token }) => token === ANSWER_CHAT),
  );
  const { getCanvas } = useEditor();
  const [answeringBot] = useState(() =>
    getCanvas()
      .nodes.filter(({ type }) => type === NodeType.TELEGRAM_TRIGGER)
      .filter(({ id }) => groups.some(({ nodeId }) => nodeId === id))
      .map((trigger) => trigger.data.credentialId)
      .find((id) => typeof id === "string"),
  );
  const form = useForm<TelegramFormValues>({
    resolver: zodResolver(
      telegramFormSchema.superRefine(
        refineStep(takenNames, ["chatId", "content"]),
      ),
    ),
    defaultValues: {
      variableName: defaultVariableName,
      credentialId: data.credentialId ?? answeringBot ?? "",
      chatId: data.chatId || (canAnswer ? ANSWER_CHAT : ""),
      content: data.content ?? "",
      hidePreview: data.hidePreview === true,
    },
  });
  const credentialId = form.watch("credentialId");
  const isAnswer = canAnswer && form.watch("chatId").trim() === ANSWER_CHAT;

  const setChat = (chatId: string) =>
    form.setValue("chatId", chatId, {
      shouldDirty: true,
      shouldValidate: true,
    });

  return (
    <StepForm
      form={form}
      nodeId={node.id}
      nodeType={node.type}
      description="Your bot sends a message to a person, group or channel."
      toNodeData={(values) => values}
      onClose={onClose}
    >
      <div className="space-y-3">
        <CredentialField
          form={form as unknown as CredentialForm}
          label="Telegram bot"
          type={getCredentialTypeForNode(NodeType.TELEGRAM)}
          hasStoredSecret={false}
        />
        <SetupHelp
          title="How to make a bot"
          steps={TELEGRAM_CONFIG.setupSteps}
        />
      </div>

      <div className="space-y-3">
        <TemplateField
          control={form.control}
          name="chatId"
          label="Send to (chat ID)"
          placeholder="123456789"
          groups={groups}
          description={
            isAnswer
              ? "Answers whoever wrote to your bot. To write to someone else, replace this with their chat ID."
              : "Send your bot a message in Telegram, then click Find my chat. For a public channel you can also type @channelname."
          }
        />
        {canAnswer && !isAnswer && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setChat(ANSWER_CHAT)}
          >
            <ReplyIcon aria-hidden />
            Answer whoever wrote
          </Button>
        )}
        {!isAnswer && (
          <FindChat
            key={credentialId}
            credentialId={credentialId}
            selectedId={form.watch("chatId")}
            onSelect={setChat}
          />
        )}
      </div>

      <TemplateField
        control={form.control}
        name="content"
        label="Message"
        placeholder="New signup: ..."
        multiline
        groups={groups}
        description={`Sent as plain text, up to ${TELEGRAM_CONFIG.contentMax.toLocaleString("en-US")} characters. Anything longer is cut off.`}
      />

      <FormField
        control={form.control}
        name="hidePreview"
        render={({ field }) => (
          <FormItem className="flex items-center gap-2.5">
            <FormControl>
              <Checkbox
                checked={field.value}
                onCheckedChange={(checked) => field.onChange(checked === true)}
              />
            </FormControl>
            <FormLabel>Hide link previews</FormLabel>
          </FormItem>
        )}
      />

      <VariableNameField
        control={form.control}
        name="variableName"
        outputPath={TELEGRAM_CONFIG.outputField}
      />
    </StepForm>
  );
};
