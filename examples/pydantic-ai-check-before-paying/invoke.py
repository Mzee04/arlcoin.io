"""Call the pay tool the way Pydantic AI calls it, and run the agent without a model key.

Every run here goes through ``Agent.run_sync``, the entry Pydantic AI uses for a run. To call
``pay`` once with given arguments, a scripted ``FunctionModel`` asks for ``pay`` with those
arguments and then finishes, so the tool runs through Pydantic AI's own argument validation and
tool execution. The agent path uses Pydantic AI's ``TestModel``, which calls every tool the agent
has. Neither needs a provider key or the network.
"""

from __future__ import annotations

import json
from typing import Any

from pydantic_ai.messages import ModelMessage, ModelResponse, TextPart, ToolCallPart, ToolReturnPart
from pydantic_ai.models.function import AgentInfo, FunctionModel
from pydantic_ai.models.test import TestModel

from agent import PaymentRuntime, PaymentStub, apply_guard, build_agent


def _tool_returns(messages: list[ModelMessage]) -> list[ToolReturnPart]:
    return [part for message in messages for part in message.parts
            if isinstance(part, ToolReturnPart) and part.tool_name == "pay"]


def call_pay_tool(state: dict[str, Any], runtime: PaymentRuntime) -> dict[str, Any]:
    """Have the agent call ``pay`` once with ``state`` and return the parsed tool answer."""
    def script(messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
        if _tool_returns(messages):
            return ModelResponse(parts=[TextPart("done")])
        return ModelResponse(parts=[ToolCallPart("pay", dict(state), tool_call_id="pay-1")])

    result = build_agent(model=FunctionModel(script)).run_sync(
        "Pay this seller if ARL approves.", deps=runtime)
    returns = _tool_returns(result.all_messages())
    if len(returns) != 1:
        raise RuntimeError(f"the agent called pay {len(returns)} times, expected once")
    raw = returns[0].content
    return json.loads(raw) if isinstance(raw, str) else raw


def run_case(state: dict[str, Any], api: Any, stub: PaymentStub | None = None,
             **guard_options: Any) -> tuple[dict[str, Any], PaymentRuntime]:
    """Run one offer or cart against a fake Agent API. Returns the tool answer and the runtime."""
    runtime = PaymentRuntime(get=api.get, pay=stub or PaymentStub(), guard_options=guard_options)
    answer = call_pay_tool(state, runtime)
    return answer, runtime


def run_agent_case(api: Any, stub: PaymentStub | None = None,
                   **guard_options: Any) -> tuple[Any, PaymentRuntime]:
    """Run the buyer agent with Pydantic AI's TestModel, which calls every tool the agent has.

    TestModel makes up the tool arguments from the tool's schema, so ``pay`` is called with no
    offer and no cart; the guard refuses that, and the stub is never reached."""
    runtime = PaymentRuntime(get=api.get, pay=stub or PaymentStub(), guard_options=guard_options)
    result = build_agent(model=TestModel(call_tools=["pay"])).run_sync(
        "Pay this seller if ARL approves.", deps=runtime)
    return result, runtime


def run_scripted_agent_case(state: dict[str, Any], api: Any, stub: PaymentStub | None = None,
                           **guard_options: Any) -> tuple[Any, PaymentRuntime]:
    """Run the buyer agent with a scripted FunctionModel that calls ``pay`` once with ``state``."""
    runtime = PaymentRuntime(get=api.get, pay=stub or PaymentStub(), guard_options=guard_options)

    def script(messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
        if _tool_returns(messages):
            return ModelResponse(parts=[TextPart("done")])
        return ModelResponse(parts=[ToolCallPart("pay", dict(state), tool_call_id="pay-1")])

    result = build_agent(model=FunctionModel(script)).run_sync(
        "Pay this seller if ARL approves.", deps=runtime)
    return result, runtime


def run_guard_only(state: dict[str, Any], runtime: PaymentRuntime) -> dict[str, Any]:
    """Run the same plain-Python guard the pay tool uses, without Pydantic AI."""
    raw = apply_guard(runtime, state.get("offer"), state.get("cart"))
    return json.loads(raw)
