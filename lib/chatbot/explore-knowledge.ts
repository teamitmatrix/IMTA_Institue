import type { KnowledgeChunk } from "@/types/chatbot";
import { workflowSteps } from "@/data/automation-demo";
import { demoCategories } from "@/data/demos";

/** How-to tips from the /explore examples (the pre-written replies themselves are left out). */
export function exploreKnowledge(): KnowledgeChunk[] {
  return demoCategories.flatMap((category) =>
    category.examples.map((example): KnowledgeChunk => ({
      id: `demo-${category.id}-${example.id}`,
      category: "explore",
      title: `Example: ${example.title}`,
      url: `/explore#${category.id}`,
      text: `${example.title} with AI. Example: ${example.scenario}. Why the prompt works: ${example.whyItWorks.join("; ")}. Responsible use: ${example.responsibleUse}`,
      questions: [`How can AI help with ${example.title.toLowerCase()}?`, `How do I use AI for ${example.title.toLowerCase()}?`, `AI se ${example.title.toLowerCase()} kaise karein?`],
      live: false,
    })),
  );
}

export function automationKnowledge(): KnowledgeChunk[] {
  return [{
    id: "demo-automation",
    category: "explore",
    title: "Example: how an AI automation works",
    url: "/explore#automation",
    text: workflowSteps.map((s) => `${s.label}: ${s.title}. ${s.description}`).join(" "),
    questions: ["How does an AI automation work?", "What is a workflow?", "What is AI automation?", "AI automation kya hoti hai?"],
    live: false,
  }];
}
