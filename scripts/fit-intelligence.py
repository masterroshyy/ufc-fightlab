"""Fit the supervised challenger components on strictly prior UFC data. No market inputs."""
import json,sys
import numpy as np
from scipy.optimize import minimize
from scipy.special import expit
from sklearn.ensemble import GradientBoostingClassifier

data=json.load(sys.stdin)
y=np.asarray([row['y'] for row in data],dtype=float)
def matrix(name): return np.asarray([row[name] for row in data],dtype=float)
def map_fit(X,precision):
    # Independent N(0, 1/precision) coefficient priors. No intercept to preserve corner symmetry.
    def f(w):
        z=X@w
        return (np.logaddexp(0,z)-y*z).sum()+precision*(w@w)/2, X.T@(expit(z)-y)+precision*w
    out=minimize(f,np.zeros(X.shape[1]),jac=True,method='L-BFGS-B',options={'ftol':1e-12,'maxiter':600})
    if not out.success: raise RuntimeError(out.message)
    p=expit(X@out.x)
    H=X.T@((p*(1-p))[:,None]*X)+precision*np.eye(X.shape[1])
    return out.x.round(10).tolist(),np.linalg.inv(H).round(10).tolist()

x=matrix("x")
bayes,cov=map_fit(x,16.)
style,_=map_fit(matrix("matched"),36.)
fatigue,_=map_fit(matrix("fatigue"),42.)
gb=GradientBoostingClassifier(n_estimators=64,learning_rate=.065,max_depth=2,min_samples_leaf=70,random_state=17,init='zero')
gb.fit(np.concatenate([x,-x]),np.concatenate([y,1-y]))
def encode(model):
    t=model.tree_
    return [[int(t.feature[i]),float(t.threshold[i]),int(t.children_left[i]),int(t.children_right[i])] if t.children_left[i]!=-1 else [round(float(t.value[i,0,0])*gb.learning_rate,11)] for i in range(t.node_count)]
trees=[encode(m[0]) for m in gb.estimators_]
print(json.dumps(dict(bayes=bayes,cov=cov,style=style,fatigue=fatigue,trees=trees,check=gb.predict_proba(x[:100])[:,1].tolist()),allow_nan=False))
