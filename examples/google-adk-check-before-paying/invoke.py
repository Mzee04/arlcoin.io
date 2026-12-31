"""Call the pay tool the way Google ADK calls it, and run the agent without a model key.

Every run here goes through ``InMemoryRunner.run_async``, the entry ADK uses for a conversation
turn. To call ``pay`` once with given arguments, a scripted ``BaseLlm`` asks for ``pay`` with those
arguments and then finishes with a text answer, so the tool runs through ADK's own argument
validation and tool execution. Neither the demo nor the tests need a provider key or the network.
"""

from __future__ import annotations

import asyncio
import json
from typing import Any, AsyncGenerator

from google.adk.models.base_llm import BaseLlm
from google.adk.models.llm_response import LlmResponse
from google.adk.runners import InMemoryRunner
from google.genai import types
from pydantic import PrivateAttr

from agent import PaymentRuntime, PaymentStub, apply_guard, build_agent, build_pay_tool

APP_NAME = "arl-check-before-paying"
USER_ID = "buyer"


class ScriptedPayModel(BaseLlm):
    """An ADK model that always asks the buyer to call ``pay``, then gives a final answer.

    The guard still runs inside the tool. This stand-in only proves that the agent reaches it.
    """

    model: str = "scripted-pay"
    state: dict[str, Any] = {}
    _calls: int = PrivateAttr(default=0)

    @property
    def calls(self) -> int:
        return self._calls

    async def generate_content_async(self, llm_request: Any,
                                     stream: bool = False) -> AsyncGenerator[LlmResponse, None]:
        self._calls += 1
        if self._calls == 1:
            part = types.Part(function_call=types.FunctionCall(name="pay", args=dict(self.state)))
        else:
            part = types.Part(text="done")
        yield LlmResponse(content=types.Content(role="model", parts=[part]))


def pay_tool_events(events: list[Any]) -> tuple[list[Any], list[Any]]:
    """The ``pay`` function calls and the ``pay`` function responses in the agent's events."""
    calls: list[Any] = []
    responses: list[Any] = []
    for event in events:
        for part in (event.content.parts or []) if event.content else []:
            if part.function_call is not None and part.function_call.name == "pay":
                calls.append(part.function_call)
            if part.function_response is not None and part.function_response.name == "pay":
                responses.append(part.function_response)
    return calls, responses


def final_text(events: list[Any]) -> str | None:
    """The agent's last text answer."""
    texts = [part.text for event in events for part in ((event.content.parts or []) if event.content else [])
             if part.text and event.author != "user"]
    return texts[-1] if texts else None


async def run_agent(state: dict[str, Any], runtime: PaymentRuntime) -> tuple[list[Any], ScriptedPayModel]:
    """Run the buyer agent once, with a scripted model that calls ``pay`` once with ``state``.

    Returns the events of the conversation and the model."""
    model = ScriptedPayModel(state=state)
    runner = InMemoryRunner(agent=build_agent(runtime, model=model), app_name=APP_NAME)
    session = await runner.session_service.create_session(app_name=APP_NAME, user_id=USER_ID)
    events = [event async for event in runner.run_async(
        user_id=USER_ID, session_id=session.id,
        new_message=types.Content(role="user",
                                  parts=[types.Part(text="Pay this seller if ARL approves.")]))]
    return events, model


def call_pay_tool(state: dict[str, Any], runtime: PaymentRuntime) -> dict[str, Any]:
    """Have the agent call ``pay`` once with ``state`` and return the parsed tool answer."""
    events, _ = asyncio.run(run_agent(state, runtime))
    _, responses = pay_tool_events(events)
    if len(responses) != 1:
        raise RuntimeError(f"the agent called pay {len(responses)} times, expected once")
    return json.loads(responses[0].response["result"])


def run_case(state: dict[str, Any], api: Any, stub: PaymentStub | None = None,
             **guard_options: Any) -> tuple[dict[str, Any], PaymentRuntime]:
    """Run one offer or cart against a fake Agent API. Returns the tool answer and the runtime."""
    runtime = PaymentRuntime(get=api.get, pay=stub or PaymentStub(), guard_options=guard_options)
    answer = call_pay_tool(state, runtime)
    return answer, runtime


def run_agent_case(state: dict[str, Any], api: Any, stub: PaymentStub | None = None,
                   **guard_options: Any) -> tuple[Any, list[Any], PaymentRuntime, ScriptedPayModel]:
    """Run the buyer agent with a scripted model that calls ``pay`` once with ``state``.

    Returns the final answer, the events of the conversation, the runtime and the model."""
    runtime = PaymentRuntime(get=api.get, pay=stub or PaymentStub(), guard_options=guard_options)
    events, model = asyncio.run(run_agent(state, runtime))
    return final_text(events), events, runtime, model


def run_tool_directly(state: dict[str, Any], runtime: PaymentRuntime) -> dict[str, Any]:
    """Call the pay tool function itself, the way plain Python code would reach it."""
    return json.loads(build_pay_tool(runtime)(**state))


def run_guard_only(state: dict[str, Any], runtime: PaymentRuntime) -> dict[str, Any]:
    """Run the same plain-Python guard the pay tool uses, without Google ADK."""
    raw = apply_guard(runtime, state.get("offer"), state.get("cart"))
    return json.loads(raw)
