"""Call the pay tool the way LlamaIndex calls it, and run the agent without a model key.

Every run here goes through ``FunctionAgent.run``, the entry LlamaIndex uses for an agent turn. To
call ``pay`` once with given arguments, a scripted ``MockFunctionCallingLLM`` asks for ``pay`` with
those arguments and then finishes with a text answer, so the tool runs through LlamaIndex's own
argument validation and tool execution. Neither the demo nor the tests need a provider key or the
network.
"""

from __future__ import annotations

import asyncio
import json
from typing import Any, Sequence

from llama_index.core.agent.workflow import FunctionAgent
from llama_index.core.agent.workflow.workflow_events import ToolCall, ToolCallResult
from llama_index.core.base.llms.types import ChatMessage, MessageRole, ToolCallBlock
from llama_index.core.llms import MockFunctionCallingLLM

from agent import PaymentRuntime, PaymentStub, apply_guard, build_agent, build_pay_tool

PROMPT = "Pay this seller if ARL approves."


class ScriptedPayModel(MockFunctionCallingLLM):
    """A LlamaIndex model that always asks the buyer to call ``pay``, then gives a final answer.

    The guard still runs inside the tool. This stand-in only proves that the agent reaches it.
    """

    state: dict[str, Any] = {}
    calls: int = 0

    def _scripted_response(self, messages: Sequence[ChatMessage], **kwargs: Any) -> ChatMessage:
        self.calls += 1
        if any(message.role == MessageRole.TOOL for message in messages):
            return ChatMessage(role=MessageRole.ASSISTANT, content="done")
        return ChatMessage(role=MessageRole.ASSISTANT, blocks=[
            ToolCallBlock(tool_call_id="scripted-pay-1", tool_name="pay", tool_kwargs=dict(self.state))])

    def _get_response_generator(self) -> Any:
        return self._scripted_response


def pay_tool_events(events: list[Any]) -> tuple[list[Any], list[Any]]:
    """The ``pay`` tool calls and the ``pay`` tool results in the agent's events."""
    calls = [e for e in events if isinstance(e, ToolCall) and e.tool_name == "pay"]
    results = [e for e in events if isinstance(e, ToolCallResult) and e.tool_name == "pay"]
    return calls, results


def final_text(result: Any) -> str | None:
    """The agent's last text answer."""
    return str(result.response.content) if result.response.content else None


async def run_agent(state: dict[str, Any], runtime: PaymentRuntime) -> tuple[Any, list[Any], ScriptedPayModel]:
    """Run the buyer agent once, with a scripted model that calls ``pay`` once with ``state``.

    Returns the agent's result, the events of the run and the model."""
    model = ScriptedPayModel(state=state)
    agent: FunctionAgent = build_agent(runtime, llm=model)
    handler = agent.run(PROMPT)
    events = [event async for event in handler.stream_events()]
    result = await handler
    return result, events, model


def call_pay_tool(state: dict[str, Any], runtime: PaymentRuntime) -> dict[str, Any]:
    """Have the agent call ``pay`` once with ``state`` and return the parsed tool answer."""
    _, events, _ = asyncio.run(run_agent(state, runtime))
    _, results = pay_tool_events(events)
    if len(results) != 1:
        raise RuntimeError(f"the agent called pay {len(results)} times, expected once")
    return json.loads(results[0].tool_output.content)


def run_case(state: dict[str, Any], api: Any, stub: PaymentStub | None = None,
             **guard_options: Any) -> tuple[dict[str, Any], PaymentRuntime]:
    """Run one offer or cart against a fake Agent API. Returns the tool answer and the runtime."""
    runtime = PaymentRuntime(get=api.get, pay=stub or PaymentStub(), guard_options=guard_options)
    answer = call_pay_tool(state, runtime)
    return answer, runtime


def run_agent_case(state: dict[str, Any], api: Any, stub: PaymentStub | None = None,
                   **guard_options: Any) -> tuple[Any, list[Any], PaymentRuntime, ScriptedPayModel]:
    """Run the buyer agent with a scripted model that calls ``pay`` once with ``state``.

    Returns the final answer, the events of the run, the runtime and the model."""
    runtime = PaymentRuntime(get=api.get, pay=stub or PaymentStub(), guard_options=guard_options)
    result, events, model = asyncio.run(run_agent(state, runtime))
    return final_text(result), events, runtime, model


def run_tool_directly(state: dict[str, Any], runtime: PaymentRuntime) -> dict[str, Any]:
    """Call the pay tool function itself, the way plain Python code would reach it."""
    return json.loads(build_pay_tool(runtime)(**state))


def run_guard_only(state: dict[str, Any], runtime: PaymentRuntime) -> dict[str, Any]:
    """Run the same plain-Python guard the pay tool uses, without LlamaIndex."""
    raw = apply_guard(runtime, state.get("offer"), state.get("cart"))
    return json.loads(raw)
