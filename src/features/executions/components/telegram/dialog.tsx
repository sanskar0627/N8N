"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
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
import { StepForm } from "@/features/editor/components/step-form";
import { TemplateField } from "@/features/editor/components/template-field";
import { VariableNameField } from "@/features/editor/components/variable-name-field";
import {
  refineStep,
  type StepDialogProps,
} from "@/features/editor/lib/step-form";
import { NodeType } from "@/generated/prisma/enums";
import { TELEGRAM_CONFIG } from "./config";
import { FindChat } from "./find-chat";
import { type TelegramFormValues, telegramFormSchema } from "./schema";

export const TelegramDialog = ({
  node,
  groups,
  takenNames,
  defaultVariableName,
  onClose,
}: StepDialogProps) => {
  const data = node.data as Partial<TelegramFormValues>;
  const form = useForm<TelegramFormValues>({
    resolver: zodResolver(
      telegramFormSchema.superRefine(
        refineStep(takenNames, ["chatId", "content"]),
      ),
    ),
    defaultValues: {
      variableName: defaultVariableName,
      credentialId: data.credentialId ?? "",
      chatId: data.chatId ?? "",
      content: data.content ?? "",
      hidePreview: data.hidePreview === true,
    },
  });
  const credentialId = form.watch("credentialId");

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
        <details className="text-sm text-muted-foreground">
          <summary className="w-fit cursor-pointer rounded-sm outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
            How to make a bot
          </summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>In Telegram, open a chat with @BotFather</li>
            <li>Send /newbot and choose a name</li>
            <li>Copy the token it gives you and add it here</li>
            <li>Open your new bot, press Start and send it a message</li>
          </ol>
        </details>
      </div>

      <div className="space-y-3">
        <TemplateField
          control={form.control}
          name="chatId"
          label="Send to (chat ID)"
          placeholder="123456789"
          groups={groups}
          description="Send your bot a message in Telegram, then click Find my chat. For a public channel you can also type @channelname."
        />
        <FindChat
          key={credentialId}
          credentialId={credentialId}
          selectedId={form.watch("chatId")}
          onSelect={(chatId) =>
            form.setValue("chatId", chatId, {
              shouldDirty: true,
              shouldValidate: true,
            })
          }
        />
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
