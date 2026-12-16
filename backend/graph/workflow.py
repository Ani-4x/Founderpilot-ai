import sqlite3
from typing import TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.types import interrupt
from langgraph.checkpoint.sqlite import SqliteSaver
from backend.agents import ideation, research, validation, planner

class State(TypedDict, total=False):
    project_id: int
    brief: dict
    ideas: list
    selected_ids: list
    notes: str
    selected_ideas: list
    research: dict
    validation: dict
    final_decision: dict
    blueprint: dict

def ideation_node(state: State):
    return {"ideas": [i.model_dump() for i in ideation.generate_ideas(state["brief"]).ideas]}

def human_checkpoint_1(state: State):
    d = interrupt({"checkpoint": "idea_selection", "ideas": state["ideas"]})  # real pause
    return {"selected_ids": d["selected_ids"], "selected_ideas": d["selected_ideas"], "notes": d.get("notes", "")}

def research_node(state: State):
    return {"research": {str(i["id"]): research.research_idea(i, state["brief"]) for i in state["selected_ideas"]}}

def validation_node(state: State):
    return {"validation": {str(i["id"]): validation.assess_idea(i, state["research"][str(i["id"])], state["brief"])
                           for i in state["selected_ideas"]}}

def human_checkpoint_2(state: State):
    return {"final_decision": interrupt({"checkpoint": "mvp_direction"})}

def planner_node(state: State):
    d = state["final_decision"]
    idea = next(i for i in state["selected_ideas"] if i["id"] == d["idea_id"])
    k = str(idea["id"])
    return {"blueprint": planner.build_blueprint(idea, state["research"].get(k), state["validation"].get(k), state["brief"], d)}

def make_checkpointer(target: str):
    """A SQLite file path for local use, or a Postgres URL (e.g. Neon) for hosted deployments with no persistent disk."""
    if target.startswith(("postgres://", "postgresql://")):
        from psycopg.rows import dict_row
        from psycopg_pool import ConnectionPool
        from langgraph.checkpoint.postgres import PostgresSaver
        # autocommit + dict_row are required by PostgresSaver; check= revives connections dropped while Neon was suspended.
        pool = ConnectionPool(target, min_size=1, max_size=4, check=ConnectionPool.check_connection, open=True,
                              kwargs={"autocommit": True, "row_factory": dict_row, "prepare_threshold": 0})
        saver = PostgresSaver(pool)
        saver.setup()   # creates the checkpoint tables on first run; a no-op afterwards
        return saver
    return SqliteSaver(sqlite3.connect(target, check_same_thread=False))

def build_graph(checkpoint_path: str):
    g = StateGraph(State)
    for name, fn in [("ideation", ideation_node), ("human_approval_1", human_checkpoint_1), ("research", research_node),
                     ("validation", validation_node), ("human_approval_2", human_checkpoint_2), ("planner", planner_node)]:
        g.add_node(name, fn)
    g.add_edge(START, "ideation")
    for a, b in [("ideation", "human_approval_1"), ("human_approval_1", "research"), ("research", "validation"),
                 ("validation", "human_approval_2"), ("human_approval_2", "planner"), ("planner", END)]:
        g.add_edge(a, b)
    return g.compile(checkpointer=make_checkpointer(checkpoint_path))

def thread_config(project_id: int):
    return {"configurable": {"thread_id": f"project-{project_id}"}}
