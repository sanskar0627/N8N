"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { PlusIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StepForm } from "@/features/editor/components/step-form";
import { TemplateField } from "@/features/editor/components/template-field";
import { VariableNameField } from "@/features/editor/components/variable-name-field";
import {
  refineStep,
  type StepDialogProps,
} from "@/features/editor/lib/step-form";
import { hasStoredSecret } from "@/features/workflows/lib/stored-secret";
import { readSavedHeaderName } from "./saved-header";
import { SavedHeaderField } from "./saved-header-field";
import {
  HTTP_METHODS,
  type HttpRequestFormValues,
  hasRequestBody,
  httpRequestFormSchema,
  toHttpRequestData,
} from "./schema";
import { isTimeoutSeconds, REQUEST_TIMEOUT } from "./timeout";

export const HttpRequestDialog = ({
  node,
  groups,
  takenNames,
  defaultVariableName,
  onClose,
}: StepDialogProps) => {
  const data = node.data as Partial<HttpRequestFormValues>;
  const form = useForm<HttpRequestFormValues>({
    resolver: zodResolver(
      httpRequestFormSchema.superRefine(refineStep(takenNames, [])),
    ),
    defaultValues: {
      variableName: defaultVariableName,
      endpoint: data.endpoint ?? "",
      method: data.method ?? "GET",
      body: data.body ?? "",
      headers: data.headers ?? [],
      keepGoing: data.keepGoing === true,
      timeoutSeconds: isTimeoutSeconds(data.timeoutSeconds)
        ? data.timeoutSeconds
        : undefined,
    },
  });
  const [hasKeyDraft, setHasKeyDraft] = useState(false);
  const [isKeyForgotten, setIsKeyForgotten] = useState(false);
  const headers = useFieldArray({ control: form.control, name: "headers" });
  const showBody = hasRequestBody(form.watch("method"));

  return (
    <StepForm
      form={form}
      nodeId={node.id}
      nodeType={node.type}
      description="Call an API and pass its response to the next steps."
      toNodeData={toHttpRequestData}
      hasDraft={hasKeyDraft}
      onDraftLeft={() => setIsKeyForgotten(true)}
      onClose={onClose}
    >
      <div className="grid gap-6 sm:grid-cols-[8rem_1fr] sm:items-start sm:gap-3">
        <FormField
          control={form.control}
          name="method"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="min-h-6">Method</FormLabel>
              <Select value={field.value} onValueChange={field.onChange}>
                <FormControl>
                  <SelectTrigger className="w-full font-medium">
                    <SelectValue />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {HTTP_METHODS.map((method) => (
                    <SelectItem key={method} value={method}>
                      {method}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
        <TemplateField
          control={form.control}
          name="endpoint"
          label="URL"
          placeholder="https://api.example.com/users"
          groups={groups}
        />
      </div>

      {showBody && (
        <TemplateField
          control={form.control}
          name="body"
          label="JSON body"
          multiline
          placeholder={'{\n  "name": "Ada"\n}'}
          className="font-mono text-sm"
          groups={groups}
          description={
            <>
              For text from another step, use {"{{json variable}}"} without
              quotes around it. Quotes and line breaks are then escaped for you.
            </>
          }
        />
      )}

      <SavedHeaderField
        nodeId={node.id}
        initialName={readSavedHeaderName(node.data)}
        isInitiallySaved={hasStoredSecret(node.data)}
        unsavedMessage={
          isKeyForgotten ? "Press Save key first, or Cancel" : undefined
        }
        onDraftChange={(hasDraft) => {
          setHasKeyDraft(hasDraft);
          setIsKeyForgotten(false);
        }}
      />

      <fieldset className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <legend className="contents text-sm font-medium">Headers</legend>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => headers.append({ key: "", value: "" })}
          >
            <PlusIcon aria-hidden />
            Add header
          </Button>
        </div>
        {headers.fields.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Optional. Add one for a custom content type or a value from another
            step.
          </p>
        )}
        {headers.fields.map((row, index) => (
          <div
            key={row.id}
            className="grid grid-cols-[1fr_auto] items-start gap-2 max-sm:border-b max-sm:pb-3 sm:grid-cols-[2fr_3fr_auto]"
          >
            <FormField
              control={form.control}
              name={`headers.${index}.key`}
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <Input
                      {...field}
                      aria-label={`Header ${index + 1} name`}
                      placeholder="Authorization"
                      autoComplete="off"
                      className="font-mono text-sm"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="min-w-0 max-sm:order-3 max-sm:col-span-2">
              <TemplateField
                control={form.control}
                name={`headers.${index}.value`}
                label={`Header ${index + 1} value`}
                placeholder="Bearer ..."
                className="font-mono text-sm"
                groups={groups}
                compact
              />
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Remove header ${index + 1}`}
              onClick={() => headers.remove(index)}
              className="text-muted-foreground hover:text-destructive"
            >
              <XIcon aria-hidden />
            </Button>
          </div>
        ))}
      </fieldset>

      <FormField
        control={form.control}
        name="keepGoing"
        render={({ field }) => (
          <FormItem className="grid grid-cols-[auto_1fr] gap-x-2.5 gap-y-1">
            <FormControl>
              <Checkbox
                checked={field.value === true}
                onCheckedChange={(checked) => field.onChange(checked === true)}
              />
            </FormControl>
            <FormLabel>Keep going if the request fails</FormLabel>
            <FormDescription className="col-start-2">
              The run continues, and a Condition can check{" "}
              <code className="break-all">
                {`{{${form.watch("variableName") || "name"}.ok}}`}
              </code>{" "}
              to see whether it worked.
            </FormDescription>
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="timeoutSeconds"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Give up after</FormLabel>
            <div className="flex items-center gap-2">
              <FormControl>
                <Input
                  {...field}
                  type="number"
                  inputMode="numeric"
                  min={REQUEST_TIMEOUT.minSeconds}
                  max={REQUEST_TIMEOUT.maxSeconds}
                  step={1}
                  value={field.value ?? ""}
                  onChange={({ target }) =>
                    field.onChange(
                      target.value === "" ? undefined : target.valueAsNumber,
                    )
                  }
                  className="w-24"
                />
              </FormControl>
              <span className="text-sm">seconds</span>
            </div>
            <FormDescription>
              Optional, from {REQUEST_TIMEOUT.minSeconds} to{" "}
              {REQUEST_TIMEOUT.maxSeconds}. Leave it empty to wait up to a
              minute for an answer.
            </FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />

      <VariableNameField
        control={form.control}
        name="variableName"
        outputPath="httpResponse.data"
      />
    </StepForm>
  );
};
