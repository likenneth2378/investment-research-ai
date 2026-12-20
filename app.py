"""Run with python run_local.py for single-user persistence, or streamlit run app.py."""

from pathlib import Path
from runpy import run_path

import streamlit as st

from tracework.ui import run

st.set_page_config(page_title="Trace · 溯证", layout="wide")
if run():
    run_path(str(Path(__file__).with_name("investment.py")))
